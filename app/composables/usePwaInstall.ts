interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const deferredPrompt = ref<BeforeInstallPromptEvent | null>(null);
const isStandalone = ref(false);
const isIos = ref(false);
const installing = ref(false);

let initialized = false;

function isBeforeInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  return "prompt" in event && typeof event.prompt === "function" && "userChoice" in event;
}

function checkStandalone(): boolean {
  if (!import.meta.client) {
    return false;
  }

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function checkIos(): boolean {
  if (!import.meta.client) {
    return false;
  }

  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function usePwaInstall() {
  const canPrompt = computed(() => !isStandalone.value && Boolean(deferredPrompt.value));

  function init() {
    if (!import.meta.client || initialized) {
      return;
    }
    initialized = true;

    isStandalone.value = checkStandalone();
    isIos.value = checkIos();

    const displayModeQuery = window.matchMedia("(display-mode: standalone)");
    displayModeQuery.addEventListener("change", (event) => {
      isStandalone.value = event.matches || checkStandalone();
    });

    window.addEventListener("beforeinstallprompt", (event) => {
      if (!isBeforeInstallPromptEvent(event)) {
        return;
      }
      event.preventDefault();
      deferredPrompt.value = event;
    });

    window.addEventListener("appinstalled", () => {
      isStandalone.value = true;
      deferredPrompt.value = null;
    });
  }

  async function install(): Promise<"accepted" | "dismissed" | "unavailable"> {
    const promptEvent = deferredPrompt.value;
    if (!promptEvent || installing.value) {
      return "unavailable";
    }

    installing.value = true;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      deferredPrompt.value = null;
      if (outcome === "accepted") {
        isStandalone.value = true;
      }
      return outcome;
    } finally {
      installing.value = false;
    }
  }

  return {
    isStandalone,
    isIos,
    canPrompt,
    installing,
    init,
    install,
  };
}
