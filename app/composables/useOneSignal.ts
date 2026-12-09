interface OneSignalPushSubscription {
  optedIn: boolean;
  optIn: () => Promise<void>;
  optOut: () => Promise<void>;
  addEventListener: (event: "change", handler: () => void) => void;
}

interface OneSignalNotifications {
  permissionNative: NotificationPermission;
  isPushSupported: () => boolean;
  requestPermission: () => Promise<void>;
  addEventListener: (event: "permissionChange", handler: (permission: boolean) => void) => void;
}

interface OneSignalUser {
  PushSubscription: OneSignalPushSubscription;
}

interface OneSignalSDK {
  init: (options: { appId: string; allowLocalhostAsSecureOrigin?: boolean }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: OneSignalNotifications;
  User: OneSignalUser;
}

type OneSignalDeferredCallback = (oneSignal: OneSignalSDK) => void | Promise<void>;

declare global {
  interface Window {
    OneSignalDeferred?: Array<OneSignalDeferredCallback>;
  }
}

type PushStatus =
  | "unconfigured"
  | "unsupported"
  | "idle"
  | "loading"
  | "ready"
  | "subscribed"
  | "error";

const ONESIGNAL_SCRIPT_SRC = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";

const isSupported = ref(true);
const isReady = ref(false);
const isSubscribed = ref(false);
const permission = ref<NotificationPermission>("default");
const loading = ref(false);
const error = ref<string | null>(null);

let initPromise: Promise<OneSignalSDK | null> | null = null;
let listenersAttached = false;
let loggedInExternalId: string | null = null;

function syncState(oneSignal: OneSignalSDK) {
  isSupported.value = oneSignal.Notifications.isPushSupported();
  permission.value =
    oneSignal.Notifications.permissionNative ??
    (typeof Notification !== "undefined" ? Notification.permission : "default");
  isSubscribed.value = Boolean(oneSignal.User.PushSubscription.optedIn);
}

function attachListeners(oneSignal: OneSignalSDK) {
  if (listenersAttached) {
    return;
  }
  listenersAttached = true;

  oneSignal.Notifications.addEventListener("permissionChange", () => {
    syncState(oneSignal);
  });

  oneSignal.User.PushSubscription.addEventListener("change", () => {
    syncState(oneSignal);
  });
}

function loadSdkScript(): Promise<void> {
  if (!import.meta.client) {
    return Promise.resolve();
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${ONESIGNAL_SCRIPT_SRC}"]`,
  );
  if (existing) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = ONESIGNAL_SCRIPT_SRC;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load OneSignal SDK"));
    document.head.append(script);
  });
}

async function syncLogin(oneSignal: OneSignalSDK, externalUserId?: string) {
  if (!externalUserId || loggedInExternalId === externalUserId) {
    return;
  }
  await oneSignal.login(externalUserId);
  loggedInExternalId = externalUserId;
}

export function useOneSignal() {
  const config = useRuntimeConfig();
  const appId = computed(() => config.public.onesignal.appId.trim());
  const isConfigured = computed(() => appId.value.length > 0);

  const status = computed<PushStatus>(() => {
    if (!isConfigured.value) {
      return "unconfigured";
    }
    if (loading.value) {
      return "loading";
    }
    if (error.value) {
      return "error";
    }
    if (!isSupported.value) {
      return "unsupported";
    }
    if (isSubscribed.value) {
      return "subscribed";
    }
    return isReady.value ? "ready" : "idle";
  });

  async function ensureInitialized(): Promise<OneSignalSDK | null> {
    if (!import.meta.client || !isConfigured.value) {
      return null;
    }

    if (initPromise) {
      return initPromise;
    }

    initPromise = (async () => {
      const queue = window.OneSignalDeferred ?? [];
      window.OneSignalDeferred = queue;

      const sdkPromise = new Promise<OneSignalSDK>((resolve, reject) => {
        queue.push(async (oneSignal) => {
          try {
            await oneSignal.init({
              appId: appId.value,
              allowLocalhostAsSecureOrigin: true,
            });
            attachListeners(oneSignal);
            syncState(oneSignal);
            isReady.value = true;
            resolve(oneSignal);
          } catch (error_) {
            reject(error_);
          }
        });
      });

      await loadSdkScript();
      return await sdkPromise;
    })().catch((error_: unknown) => {
      initPromise = null;
      error.value = error_ instanceof Error ? error_.message : "Failed to initialize OneSignal";
      return null;
    });

    return initPromise;
  }

  async function init(externalUserId?: string) {
    if (!isConfigured.value) {
      return;
    }

    loading.value = true;
    error.value = null;

    try {
      const oneSignal = await ensureInitialized();
      if (!oneSignal) {
        return;
      }
      await syncLogin(oneSignal, externalUserId);
      syncState(oneSignal);
    } catch (error_) {
      error.value =
        error_ instanceof Error ? error_.message : "Failed to initialize push notifications";
    } finally {
      loading.value = false;
    }
  }

  async function enablePush(externalUserId?: string) {
    if (!isConfigured.value) {
      return;
    }

    loading.value = true;
    error.value = null;

    try {
      const oneSignal = await ensureInitialized();
      if (!oneSignal) {
        return;
      }

      await syncLogin(oneSignal, externalUserId);
      await oneSignal.Notifications.requestPermission();
      await oneSignal.User.PushSubscription.optIn();
      syncState(oneSignal);
    } catch (error_) {
      error.value =
        error_ instanceof Error ? error_.message : "Failed to enable push notifications";
    } finally {
      loading.value = false;
    }
  }

  async function disablePush() {
    if (!isConfigured.value) {
      return;
    }

    loading.value = true;
    error.value = null;

    try {
      const oneSignal = await ensureInitialized();
      if (!oneSignal) {
        return;
      }

      await oneSignal.User.PushSubscription.optOut();
      syncState(oneSignal);
    } catch (error_) {
      error.value =
        error_ instanceof Error ? error_.message : "Failed to disable push notifications";
    } finally {
      loading.value = false;
    }
  }

  async function promptOnce(externalUserId: string) {
    if (!import.meta.client || !isConfigured.value) {
      return;
    }

    const storageKey = `push-prompted:${externalUserId}`;
    if (localStorage.getItem(storageKey)) {
      return;
    }

    if (!(await ensureInitialized())) {
      return;
    }
    if (!isSupported.value || permission.value !== "default") {
      return;
    }

    localStorage.setItem(storageKey, "1");
    await enablePush(externalUserId);
  }

  async function logout() {
    if (!isConfigured.value || !initPromise) {
      loggedInExternalId = null;
      isSubscribed.value = false;
      return;
    }

    try {
      const oneSignal = await initPromise;
      if (oneSignal) {
        await oneSignal.logout();
      }
    } catch {
      // Best-effort cleanup during sign-out.
    } finally {
      loggedInExternalId = null;
      isSubscribed.value = false;
    }
  }

  return {
    status,
    permission,
    error,
    init,
    enablePush,
    disablePush,
    promptOnce,
    logout,
  };
}
