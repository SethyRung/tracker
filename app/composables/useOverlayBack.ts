import type { Ref } from "vue";
import type { Router } from "vue-router";
import { formatLayerHash, parseLayerDepth } from "#shared/utils/overlay-routing";

interface OverlayLayerEntry {
  hash: string;
  close: () => void;
}

const stack: Array<OverlayLayerEntry> = [];
const registeredRouters = new WeakSet<Router>();
const pendingCloseTimers = new Set<ReturnType<typeof setTimeout>>();

let pushGeneration = 0;
let closingFromHistory = false;

function cancelAllPendingCloseTimers() {
  for (const timer of pendingCloseTimers) {
    clearTimeout(timer);
  }
  pendingCloseTimers.clear();
}

function ensureRouterHooks(router: Router) {
  if (registeredRouters.has(router)) {
    return;
  }
  registeredRouters.add(router);

  router.beforeEach((to, from) => {
    if (to.path !== from.path) {
      cancelAllPendingCloseTimers();
    }
  });

  router.afterEach((to, from) => {
    const targetDepth = to.path === from.path ? parseLayerDepth(to.hash) : 0;
    if (stack.length <= targetDepth) {
      return;
    }

    closingFromHistory = true;
    try {
      while (stack.length > targetDepth) {
        const entry = stack.pop();
        entry?.close();
      }
    } finally {
      closingFromHistory = false;
    }
  });
}

function pushLayerEntry(close: () => void): OverlayLayerEntry {
  const entry: OverlayLayerEntry = {
    hash: formatLayerHash(stack.length + 1),
    close,
  };
  stack.push(entry);
  pushGeneration += 1;
  return entry;
}

function removeLayerEntry(entry: OverlayLayerEntry): boolean {
  const index = stack.indexOf(entry);
  if (index === -1) {
    return false;
  }
  const wasTop = index === stack.length - 1;
  stack.splice(index, 1);
  return wasTop;
}

function isClosingFromHistory(): boolean {
  return closingFromHistory;
}

function cancelScheduledBack(timer: ReturnType<typeof setTimeout> | null) {
  if (timer !== null) {
    clearTimeout(timer);
    pendingCloseTimers.delete(timer);
  }
}

function scheduleHistoryBack(
  router: Router,
  entryHash: string,
  onDone: (timer: ReturnType<typeof setTimeout>) => void,
): ReturnType<typeof setTimeout> {
  const generationAtClose = pushGeneration;
  const timer = setTimeout(() => {
    pendingCloseTimers.delete(timer);
    onDone(timer);
    if (pushGeneration === generationAtClose && router.currentRoute.value.hash === entryHash) {
      router.back();
    }
  }, 0);
  pendingCloseTimers.add(timer);
  return timer;
}

export function useOverlayBack(open: Ref<boolean | undefined>): void;
export function useOverlayBack(active: Readonly<Ref<boolean>>, onClose: () => void): void;
export function useOverlayBack(
  active: Readonly<Ref<boolean | undefined>>,
  onClose?: () => void,
): void {
  if (!import.meta.client) {
    return;
  }

  const route = useRoute();
  const router = useRouter();
  ensureRouterHooks(router);

  const currentEntry = shallowRef<OverlayLayerEntry | null>(null);
  const localTimer = ref<ReturnType<typeof setTimeout> | null>(null);

  function clearLocalTimer() {
    if (localTimer.value !== null) {
      cancelScheduledBack(localTimer.value);
      localTimer.value = null;
    }
  }

  watch(
    () => Boolean(active.value),
    (isOpen, wasOpen) => {
      if (isOpen && !wasOpen) {
        clearLocalTimer();
        if (currentEntry.value) {
          removeLayerEntry(currentEntry.value);
        }

        const entry = pushLayerEntry(() => {
          currentEntry.value = null;
          if (onClose) {
            onClose();
          } else {
            (active as Ref<boolean | undefined>).value = false;
          }
        });

        currentEntry.value = entry;
        void router.push({ query: route.query, hash: entry.hash });
        return;
      }

      if (!isOpen && wasOpen) {
        const entry = currentEntry.value;
        currentEntry.value = null;
        if (!entry) {
          return;
        }

        if (isClosingFromHistory()) {
          removeLayerEntry(entry);
          return;
        }

        const wasTop = removeLayerEntry(entry);
        if (!wasTop) {
          return;
        }

        clearLocalTimer();
        localTimer.value = scheduleHistoryBack(router, entry.hash, (firedTimer) => {
          if (localTimer.value === firedTimer) {
            localTimer.value = null;
          }
        });
      }
    },
  );

  onScopeDispose(() => {
    clearLocalTimer();
    if (currentEntry.value) {
      removeLayerEntry(currentEntry.value);
      currentEntry.value = null;
    }
  });
}
