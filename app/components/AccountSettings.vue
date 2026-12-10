<script setup lang="ts">
import { z } from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";
import type {
  NotificationPreferenceKey,
  NotificationPreferences,
} from "#shared/types/notification";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "#shared/types/notification";
import { MAX_AVATAR_BYTES, MAX_AVATAR_SIZE_MB } from "#shared/utils/avatar-upload";
import { normalizePhone } from "#shared/utils/contact";

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: [] }>();

const { t, locale, setLocale } = useI18n();
const { user, session, fetchSession, signOut, updateUser } = useUserSession();
const {
  logout: logoutOneSignal,
  enablePush,
  disablePush,
  status: pushState,
  permission: pushPermission,
} = useOneSignal();
const {
  isStandalone,
  isIos,
  canPrompt,
  installing: installingPwa,
  install: installPwa,
} = usePwaInstall();
const revokeSessions = useAuthClientAction((client) => client.revokeSessions);
const toast = useToast();
const profileFormId = useId();
const fileInput = useTemplateRef("fileInput");
const heroEl = useTemplateRef("heroEl");
const menuScrollEl = useTemplateRef("menuScrollEl");
const menuScrollTop = ref(0);

function onMenuScroll() {
  menuScrollTop.value = menuScrollEl.value?.scrollTop ?? 0;
}

const heroStyle = computed(() => {
  const distance = heroEl.value?.offsetHeight || 180;
  const progress = Math.min(1, Math.max(0, menuScrollTop.value / distance));
  return {
    opacity: String(1 - progress * 0.85),
    transform: `translateY(${-progress * 12}px) scale(${1 - progress * 0.08})`,
  };
});

type AccountView = "menu" | "profile" | "security" | "notifications";

const view = ref<AccountView>("menu");
const languageDrawerOpen = ref(false);

useOverlayBack(
  computed(() => Boolean(open.value) && view.value !== "menu"),
  () => {
    view.value = "menu";
  },
);
useOverlayBack(languageDrawerOpen);

const modalTitle = computed(() => {
  switch (view.value) {
    case "profile":
      return t("account.my_profile");
    case "security":
      return t("account.security");
    case "notifications":
      return t("notifications.title");
    default:
      return t("common.account");
  }
});

const languageOptions: Array<{ code: "km" | "en"; label: string }> = [
  { code: "km", label: "ភាសាខ្មែរ" },
  { code: "en", label: "English" },
];

const currentLanguageLabel = computed(() => (locale.value === "km" ? "ភាសាខ្មែរ" : "English"));

async function selectLanguage(code: "km" | "en") {
  await setLocale(code);
  languageDrawerOpen.value = false;
}

const { data, status, refresh } = useLazyFetch("/api/account", {
  server: false,
  immediate: false,
});
const { data: preferencesData, refresh: refreshPreferences } = useLazyFetch(
  "/api/notifications/preferences",
  {
    server: false,
    immediate: false,
  },
);
const account = computed(() => (isSuccessResponse(data.value) ? data.value.data : null));
const preferences = reactive<NotificationPreferences>({ ...DEFAULT_NOTIFICATION_PREFERENCES });
const savingPreference = ref<NotificationPreferenceKey | null>(null);
const loadFailed = computed(
  () => status.value === "error" || (status.value === "success" && !account.value),
);

const profileSchema = computed(() =>
  z.object({
    name: z
      .string(t("common.required"))
      .trim()
      .min(1, t("common.required"))
      .max(80, t("common.max_characters", { max: 80 })),
    phone: z
      .string()
      .refine(
        (value) => !value || !!normalizePhone(value),
        t("common.use_an_international_phone_number"),
      ),
  }),
);
type ProfileSchema = z.output<typeof profileSchema.value>;

const passwordSchema = computed(() =>
  z
    .object({
      currentPassword: z.string(t("common.required")).min(1, t("common.required")),
      newPassword: z
        .string(t("common.required"))
        .min(8, t("common.password_must_be_at_least_8_characters"))
        .max(128, t("common.max_characters", { max: 128 })),
      confirmPassword: z
        .string(t("common.please_confirm_your_password"))
        .min(8, t("common.please_confirm_your_password")),
    })
    .refine((value) => value.newPassword === value.confirmPassword, {
      message: t("common.passwords_do_not_match"),
      path: ["confirmPassword"],
    }),
);
type PasswordSchema = z.output<typeof passwordSchema.value>;

const profileState = reactive<ProfileSchema>({ name: "", phone: "" });
const passwordState = reactive<Partial<PasswordSchema>>({
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});

const interaction = reactive({
  savingProfile: false,
  savingPassword: false,
  avatarAction: null as "upload" | "remove" | null,
  showCurrent: false,
  showNew: false,
  signOutMode: null as "one" | "all" | null,
});

const busy = computed(
  () =>
    interaction.savingProfile ||
    interaction.savingPassword ||
    !!interaction.avatarAction ||
    !!interaction.signOutMode,
);

const pushConfigured = computed(() => pushState.value !== "unconfigured");
const pushSupported = computed(() => pushState.value !== "unsupported");
const pushLoading = computed(() => pushState.value === "loading");
const pushBlocked = computed(() => pushPermission.value === "denied");
const pushEnabled = computed(
  () => pushState.value === "subscribed" && pushPermission.value === "granted",
);
const pushStatus = computed(() => {
  if (!pushSupported.value) {
    return t("notifications.unsupported");
  }
  if (pushBlocked.value) {
    return t("notifications.blocked_hint");
  }
  return pushEnabled.value ? t("notifications.status_enabled") : t("notifications.status_disabled");
});

async function onTogglePush(enabled: boolean) {
  if (enabled) {
    await enablePush(user.value?.id);
    return;
  }
  await disablePush();
}

const preferenceRows = computed<
  Array<{ key: NotificationPreferenceKey; label: string; hint: string }>
>(() => [
  {
    key: "bills",
    label: t("notifications.pref_bills"),
    hint: t("notifications.pref_bills_hint"),
  },
  {
    key: "requests",
    label: t("notifications.pref_requests"),
    hint: t("notifications.pref_requests_hint"),
  },
  {
    key: "roomActivity",
    label: t("notifications.pref_room_activity"),
    hint: t("notifications.pref_room_activity_hint"),
  },
  {
    key: "foodPick",
    label: t("common.food_picker"),
    hint: t("notifications.pref_food_pick_hint"),
  },
]);

async function onTogglePreference(key: NotificationPreferenceKey, enabled: boolean) {
  if (savingPreference.value) {
    return;
  }
  const previous = preferences[key];
  preferences[key] = enabled;
  savingPreference.value = key;
  try {
    const res = await $fetch<ApiResponse<NotificationPreferences>>(
      "/api/notifications/preferences",
      {
        method: "PATCH",
        body: { [key]: enabled },
      },
    );
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    Object.assign(preferences, res.data);
  } catch (error) {
    preferences[key] = previous;
    toast.add({
      title: t("common.could_not_save"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  } finally {
    savingPreference.value = null;
  }
}

const showInstallCard = computed(() => !isStandalone.value && (canPrompt.value || isIos.value));

async function onInstallApp() {
  const outcome = await installPwa();
  if (outcome === "accepted") {
    toast.add({ title: t("pwa.installed_toast"), color: "success" });
  }
}

const profileDirty = computed(
  () =>
    !!account.value &&
    (profileState.name.trim() !== account.value.name ||
      profileState.phone.trim() !== (account.value.phone ?? "")),
);

const avatarInitials = computed(() =>
  (account.value?.name ?? user.value?.name ?? "")
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase(),
);

const memberSince = computed(() =>
  user.value?.createdAt
    ? toDayJS(new Date(user.value.createdAt).toISOString())
        .tz(PHNOM_PENH_TZ)
        .locale(locale.value)
        .format("MMMM YYYY")
    : null,
);

const sessionStarted = computed(() =>
  session.value?.createdAt
    ? toDayJS(new Date(session.value.createdAt).toISOString())
        .tz(PHNOM_PENH_TZ)
        .locale(locale.value)
        .format("MMM D, YYYY")
    : null,
);

watch(
  account,
  (value) => {
    if (!value || interaction.savingProfile) {
      return;
    }
    profileState.name = value.name;
    profileState.phone = value.phone ?? "";
  },
  { immediate: true },
);

watch(
  preferencesData,
  (response) => {
    if (isSuccessResponse(response)) {
      Object.assign(preferences, response.data);
    }
  },
  { immediate: true },
);

watch(view, () => {
  menuScrollTop.value = 0;
});

watch(
  open,
  (shown) => {
    if (shown) {
      view.value = "menu";
      menuScrollTop.value = 0;
      languageDrawerOpen.value = false;
      void refresh();
      void refreshPreferences();
      return;
    }
    menuScrollTop.value = 0;
    languageDrawerOpen.value = false;
    passwordState.currentPassword = "";
    passwordState.newPassword = "";
    passwordState.confirmPassword = "";
    interaction.showCurrent = false;
    interaction.showNew = false;
  },
  { immediate: true },
);

function onPickAvatar(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) {
    return;
  }
  if (!file.type.startsWith("image/")) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("account.use_an_image_file"),
      color: "error",
      description: t("account.avatar_file_type_hint"),
    });
    return;
  }
  if (file.size > MAX_AVATAR_BYTES) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("account.image_too_large"),
      color: "error",
      description: t("account.avatar_file_size_hint", { size: MAX_AVATAR_SIZE_MB }),
    });
    return;
  }
  void uploadAvatar(file);
}

async function uploadAvatar(file: File) {
  if (interaction.avatarAction) {
    return;
  }
  interaction.avatarAction = "upload";
  try {
    const body = new FormData();
    body.append("avatar", file);
    const res = await $fetch<ApiResponse<{ image: string }>>("/api/account/avatar", {
      method: "POST",
      body,
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    await Promise.all([refresh(), fetchSession({ force: true })]);
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.saved"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: getErrorMessage(error, t("account.could_not_upload_photo")),
    });
  } finally {
    interaction.avatarAction = null;
  }
}

async function removeAvatar() {
  if (interaction.avatarAction || !account.value?.image) {
    return;
  }
  interaction.avatarAction = "remove";
  try {
    await updateUser({ image: null });
    await Promise.all([refresh(), fetchSession({ force: true })]);
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.removed"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.could_not_remove"),
      color: "error",
      description: getErrorMessage(error, t("common.try_again")),
    });
  } finally {
    interaction.avatarAction = null;
  }
}

async function onSaveProfile(event: FormSubmitEvent<ProfileSchema>) {
  if (interaction.savingProfile || !profileDirty.value) {
    return;
  }
  interaction.savingProfile = true;
  try {
    const res = await $fetch<ApiResponse<{ name: string }>>("/api/account", {
      method: "PATCH",
      body: { name: event.data.name, phone: event.data.phone.trim() || null },
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    await Promise.all([refresh(), fetchSession({ force: true })]);
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.saved"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: getErrorMessage(error, t("common.could_not_save")),
    });
  } finally {
    interaction.savingProfile = false;
  }
}

async function onChangePassword(event: FormSubmitEvent<PasswordSchema>) {
  if (interaction.savingPassword) {
    return;
  }
  interaction.savingPassword = true;
  try {
    const res = await $fetch<ApiResponse<{ signedOut: true }>>("/api/account/password", {
      method: "POST",
      body: {
        currentPassword: event.data.currentPassword,
        newPassword: event.data.newPassword,
      },
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.password_updated"),
      color: "success",
    });
    open.value = false;
    await logoutOneSignal();
    await signOut({
      onSuccess: async () => {
        await navigateTo("/");
      },
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: getErrorMessage(error, t("common.could_not_update_password")),
    });
  } finally {
    interaction.savingPassword = false;
  }
}

async function signOutCurrentDevice() {
  if (interaction.signOutMode) {
    return;
  }
  interaction.signOutMode = "one";
  try {
    open.value = false;
    await logoutOneSignal();
    await signOut({
      onSuccess: async () => {
        await navigateTo("/");
      },
    });
  } catch (error) {
    toast.add({
      title: t("common.error"),
      color: "error",
      description: getErrorMessage(error, t("common.try_again")),
    });
  } finally {
    interaction.signOutMode = null;
  }
}

async function signOutAllDevices() {
  if (interaction.signOutMode) {
    return;
  }
  interaction.signOutMode = "all";
  try {
    await revokeSessions.execute();
    if (revokeSessions.status.value !== "success") {
      throw new Error(
        revokeSessions.error.value?.message ?? t("account.could_not_sign_out_all_devices"),
      );
    }
    open.value = false;
    await logoutOneSignal();
    await signOut({
      onSuccess: async () => {
        await navigateTo("/");
      },
    });
  } catch (error) {
    toast.add({
      title: t("account.could_not_sign_out_all_devices"),
      color: "error",
      description: getErrorMessage(error, t("common.try_again")),
    });
  } finally {
    interaction.signOutMode = null;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="modalTitle"
    :dismissible="!busy"
    side="left"
    :ui="{ content: 'divide-y-0 p-0' }"
  >
    <template #content="{ close }">
      <div
        v-if="view === 'menu'"
        class="relative flex h-full flex-col overflow-hidden bg-linear-to-br from-primary-500 via-primary-600 to-primary-700 dark:from-elevated dark:via-muted dark:to-default"
      >
        <header class="relative z-20 shrink-0 text-white">
          <div class="mx-auto flex h-14 w-full max-w-xl items-center gap-1 px-2">
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="lg"
              square
              class="size-11 justify-center text-white hover:bg-white/10"
              :disabled="busy"
              @click="close()"
            />
            <h1 class="text-xl font-bold tracking-tight text-white">
              {{ $t("common.account") }}
            </h1>
          </div>
        </header>

        <div
          ref="menuScrollEl"
          class="relative z-10 no-scrollbar flex-1 overflow-y-auto overscroll-y-contain"
          @scroll.passive="onMenuScroll"
        >
          <div
            ref="heroEl"
            class="sticky top-0 z-0 mx-auto flex w-full max-w-xl flex-col items-center px-5 pt-2 pb-7 text-center will-change-transform"
            :style="heroStyle"
          >
            <template v-if="!account && !loadFailed">
              <USkeleton class="size-22 rounded-full bg-white/15" />
              <USkeleton class="mt-3.5 h-5 w-36 bg-white/15" />
              <USkeleton class="mt-1.5 h-3.5 w-44 bg-white/15" />
            </template>

            <template v-else>
              <UAvatar
                :src="account?.image ?? user?.image ?? undefined"
                :text="avatarInitials"
                size="3xl"
                class="size-22 rounded-full bg-white/15 ring-3 ring-white/90"
                :ui="{ fallback: 'text-xl font-bold text-white' }"
              />
              <p class="mt-3.5 max-w-full truncate text-lg font-bold tracking-tight text-white">
                {{ account?.name ?? user?.name }}
              </p>
              <p class="mt-0.5 max-w-full truncate text-xs text-white/75">
                {{ account?.email ?? user?.email }}
              </p>
            </template>
          </div>

          <div
            class="relative z-10 min-h-full rounded-t-3xl bg-elevated px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))] dark:bg-default"
          >
            <div class="mx-auto w-full max-w-xl space-y-3">
              <UAlert
                v-if="loadFailed"
                icon="i-lucide-circle-alert"
                color="error"
                variant="subtle"
                :title="$t('common.could_not_load')"
                :actions="[
                  {
                    label: $t('common.try_again'),
                    color: 'error',
                    variant: 'outline',
                    onClick: () => refresh(),
                  },
                ]"
              />

              <button
                type="button"
                class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] dark:bg-elevated dark:hover:bg-accented"
                @click="view = 'profile'"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                >
                  <UIcon name="i-lucide-circle-user-round" class="size-5" />
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">
                  {{ $t("account.my_profile") }}
                </span>
                <UIcon name="i-lucide-chevron-right" class="size-4.5 shrink-0 text-dimmed" />
              </button>

              <button
                type="button"
                class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] dark:bg-elevated dark:hover:bg-accented"
                @click="view = 'security'"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                >
                  <UIcon name="i-lucide-lock" class="size-5" />
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">
                  {{ $t("account.security") }}
                </span>
                <UIcon name="i-lucide-chevron-right" class="size-4.5 shrink-0 text-dimmed" />
              </button>

              <button
                type="button"
                class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] dark:bg-elevated dark:hover:bg-accented"
                @click="view = 'notifications'"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                >
                  <UIcon name="i-lucide-bell" class="size-5" />
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">
                  {{ $t("notifications.title") }}
                </span>
                <UIcon name="i-lucide-chevron-right" class="size-4.5 shrink-0 text-dimmed" />
              </button>

              <button
                type="button"
                class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] dark:bg-elevated dark:hover:bg-accented"
                @click="languageDrawerOpen = true"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                >
                  <UIcon name="i-lucide-globe" class="size-5" />
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">
                  {{ $t("account.language") }}
                </span>
                <span class="shrink-0 text-sm text-muted">{{ currentLanguageLabel }}</span>
                <UIcon name="i-lucide-chevron-right" class="size-4.5 shrink-0 text-dimmed" />
              </button>

              <AppearancePicker v-slot="{ label }">
                <button
                  type="button"
                  class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] dark:bg-elevated dark:hover:bg-accented"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                  >
                    <UIcon name="i-lucide-sun-moon" class="size-5" />
                  </span>
                  <span class="min-w-0 flex-1 truncate text-sm font-semibold text-highlighted">
                    {{ $t("common.appearance") }}
                  </span>
                  <span class="shrink-0 text-sm text-muted">{{ label }}</span>
                  <UIcon name="i-lucide-chevron-right" class="size-4.5 shrink-0 text-dimmed" />
                </button>
              </AppearancePicker>

              <template v-if="showInstallCard">
                <button
                  v-if="canPrompt"
                  type="button"
                  class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] disabled:opacity-50 dark:bg-elevated dark:hover:bg-accented"
                  :disabled="installingPwa"
                  @click="onInstallApp"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                  >
                    <UIcon name="i-lucide-smartphone" class="size-5" />
                  </span>
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <p class="truncate text-sm font-semibold text-highlighted">
                      {{ $t("pwa.install_title") }}
                    </p>
                    <p class="text-xs text-muted">{{ $t("pwa.install_description") }}</p>
                  </div>
                  <UIcon
                    v-if="installingPwa"
                    name="i-lucide-loader-circle"
                    class="size-4.5 shrink-0 animate-spin text-muted motion-reduce:animate-none"
                  />
                  <UIcon v-else name="i-lucide-download" class="size-4.5 shrink-0 text-dimmed" />
                </button>

                <div
                  v-else
                  class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 shadow-xs dark:bg-elevated"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                  >
                    <UIcon name="i-lucide-smartphone" class="size-5" />
                  </span>
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <p class="text-sm font-semibold text-highlighted">
                      {{ $t("pwa.install_title") }}
                    </p>
                    <p class="text-xs text-muted">{{ $t("pwa.ios_hint") }}</p>
                  </div>
                </div>
              </template>

              <button
                type="button"
                class="flex min-h-14 w-full items-center gap-3.5 rounded-2xl border border-default/80 bg-default px-4 py-3.5 text-start shadow-xs transition-colors hover:bg-muted active:scale-[0.99] disabled:opacity-50 dark:bg-elevated dark:hover:bg-accented"
                :disabled="!!interaction.signOutMode"
                @click="signOutCurrentDevice"
              >
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-error/10 text-error"
                >
                  <UIcon name="i-lucide-log-out" class="size-5" />
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-error">
                  {{ $t("common.sign_out") }}
                </span>
                <UIcon
                  v-if="interaction.signOutMode === 'one'"
                  name="i-lucide-loader-circle"
                  class="size-4.5 shrink-0 animate-spin text-error motion-reduce:animate-none"
                />
              </button>

              <div class="space-y-1 px-2 pt-3 text-xs text-muted">
                <p v-if="memberSince">{{ $t("account.member_since") }}: {{ memberSince }}</p>
                <p v-if="account">
                  {{ $t("rooms.households") }}:
                  {{ $t("account.active_rooms_count", account.memberships.length) }}
                </p>
                <p v-if="sessionStarted">
                  {{ $t("account.current_session") }}: {{ $t("account.signed_in") }}
                  {{ sessionStarted }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="flex h-full flex-col overflow-hidden bg-elevated">
        <header class="shrink-0 border-b border-default bg-default">
          <div class="mx-auto flex h-14 w-full max-w-xl items-center gap-1 px-2">
            <UButton
              icon="i-lucide-chevron-left"
              color="neutral"
              variant="ghost"
              size="lg"
              square
              class="size-11 justify-center"
              :disabled="busy"
              @click="view = 'menu'"
            />
            <h1 class="truncate text-xl font-bold text-highlighted">
              {{ modalTitle }}
            </h1>
          </div>
        </header>

        <div class="flex-1 overflow-y-auto px-5 py-5">
          <div class="mx-auto w-full max-w-xl space-y-6">
            <template v-if="view === 'profile'">
              <UAlert
                v-if="loadFailed"
                icon="i-lucide-circle-alert"
                color="error"
                variant="subtle"
                :title="$t('common.could_not_load')"
                :actions="[
                  {
                    label: $t('common.try_again'),
                    color: 'error',
                    variant: 'outline',
                    onClick: () => refresh(),
                  },
                ]"
              />

              <div v-else-if="!account" class="space-y-4">
                <div
                  class="flex items-center gap-4 rounded-2xl border border-default bg-default p-4 shadow-xs"
                >
                  <USkeleton class="size-18 shrink-0 rounded-full" />
                  <div class="flex-1 space-y-2">
                    <USkeleton class="h-4 w-36" />
                    <USkeleton class="h-3 w-44" />
                  </div>
                </div>
                <USkeleton v-for="index in 3" :key="index" class="h-14 rounded-xl" />
              </div>

              <template v-else>
                <div
                  class="flex items-center gap-4 rounded-2xl border border-default bg-default p-4 shadow-xs"
                >
                  <UAvatar
                    :src="account.image ?? undefined"
                    :text="avatarInitials"
                    size="3xl"
                    class="size-18 shrink-0 rounded-full bg-primary/10 ring-1 ring-primary/20"
                    :ui="{ fallback: 'font-semibold text-primary' }"
                  />

                  <div class="min-w-0 flex-1 space-y-1">
                    <p class="truncate text-lg font-bold text-highlighted">{{ account.name }}</p>
                    <p class="truncate text-xs text-muted">{{ account.email }}</p>

                    <div class="flex flex-wrap items-center gap-1.5 pt-1">
                      <UButton
                        :label="$t('account.upload_photo')"
                        icon="i-lucide-upload"
                        color="neutral"
                        variant="outline"
                        size="xs"
                        :loading="interaction.avatarAction === 'upload'"
                        :disabled="!!interaction.avatarAction"
                        @click="fileInput?.click()"
                      />
                      <UButton
                        v-if="account.image"
                        :label="$t('common.remove')"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        :loading="interaction.avatarAction === 'remove'"
                        :disabled="!!interaction.avatarAction"
                        @click="removeAvatar"
                      />
                    </div>

                    <input
                      ref="fileInput"
                      type="file"
                      accept="image/*"
                      class="hidden"
                      @change="onPickAvatar"
                    />
                  </div>
                </div>

                <UForm
                  :id="profileFormId"
                  :schema="profileSchema"
                  :state="profileState"
                  class="space-y-6"
                  @submit="onSaveProfile"
                >
                  <section class="space-y-2.5">
                    <h2 class="text-base font-bold text-highlighted">
                      {{ $t("account.contact_information") }}
                    </h2>

                    <div
                      class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
                    >
                      <div class="p-3.5">
                        <UFormField
                          :label="$t('common.phone_number')"
                          name="phone"
                          :help="$t('common.include_the_country_code_for_example_855')"
                          :ui="{ label: 'text-sm font-semibold text-highlighted' }"
                        >
                          <UInput
                            v-model="profileState.phone"
                            type="tel"
                            autocomplete="tel"
                            placeholder="+855 12 345 678"
                            size="lg"
                            class="w-full"
                            :disabled="interaction.savingProfile"
                            :ui="{ base: 'min-h-11' }"
                          />
                        </UFormField>
                      </div>

                      <div class="space-y-1 px-3.5 py-3">
                        <div class="flex items-center justify-between gap-3 text-sm">
                          <span class="shrink-0 text-muted">{{ $t("common.email") }}</span>
                          <span
                            class="flex min-w-0 items-center gap-1.5 font-semibold text-highlighted"
                          >
                            <span class="truncate">{{ account.email }}</span>
                            <UIcon name="i-lucide-lock" class="size-3.5 shrink-0 text-dimmed" />
                          </span>
                        </div>
                        <p class="text-xs text-muted">
                          {{
                            $t("account.your_email_is_used_to_sign_in_and_cannot_be_changed_here")
                          }}
                        </p>
                      </div>
                    </div>
                  </section>

                  <section class="space-y-2.5">
                    <h2 class="text-base font-bold text-highlighted">
                      {{ $t("account.personal_details") }}
                    </h2>

                    <div
                      class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
                    >
                      <div class="p-3.5">
                        <UFormField
                          :label="$t('account.display_name')"
                          name="name"
                          required
                          :ui="{ label: 'text-sm font-semibold text-highlighted' }"
                        >
                          <UInput
                            v-model="profileState.name"
                            autocomplete="name"
                            size="lg"
                            class="w-full"
                            :maxlength="80"
                            :disabled="interaction.savingProfile"
                            :ui="{ base: 'min-h-11' }"
                          />
                        </UFormField>
                      </div>

                      <div
                        v-if="memberSince"
                        class="flex items-center justify-between gap-3 px-3.5 py-3 text-sm"
                      >
                        <span class="text-muted">{{ $t("account.member_since") }}</span>
                        <span class="font-semibold text-highlighted">{{ memberSince }}</span>
                      </div>

                      <div class="flex items-center justify-between gap-3 px-3.5 py-3 text-sm">
                        <span class="text-muted">{{ $t("rooms.households") }}</span>
                        <span class="font-semibold text-highlighted">
                          {{ $t("account.active_rooms_count", account.memberships.length) }}
                        </span>
                      </div>
                    </div>
                  </section>
                </UForm>
              </template>
            </template>

            <template v-else-if="view === 'security'">
              <UForm
                :schema="passwordSchema"
                :state="passwordState"
                class="space-y-4 rounded-xl border border-default bg-default p-4"
                @submit="onChangePassword"
              >
                <div class="space-y-0.5">
                  <h2 class="text-sm font-bold text-highlighted">
                    {{ $t("account.password_security") }}
                  </h2>
                  <p class="text-xs text-muted">
                    {{
                      $t(
                        "account.you_ll_be_signed_out_after_changing_your_password_and_need_to_sign_in_",
                      )
                    }}
                  </p>
                </div>

                <UFormField
                  :label="$t('account.current_password')"
                  name="currentPassword"
                  required
                  :ui="{ label: 'text-sm font-semibold text-highlighted' }"
                >
                  <UInput
                    v-model="passwordState.currentPassword"
                    :type="interaction.showCurrent ? 'text' : 'password'"
                    autocomplete="current-password"
                    size="lg"
                    class="w-full"
                    :disabled="interaction.savingPassword"
                    :ui="{ base: 'min-h-11' }"
                  >
                    <template #trailing>
                      <UButton
                        type="button"
                        :icon="interaction.showCurrent ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        @click="interaction.showCurrent = !interaction.showCurrent"
                      />
                    </template>
                  </UInput>
                </UFormField>

                <UFormField
                  :label="$t('common.new_password')"
                  name="newPassword"
                  required
                  :help="$t('account.use_8_to_128_characters')"
                  :ui="{ label: 'text-sm font-semibold text-highlighted' }"
                >
                  <UInput
                    v-model="passwordState.newPassword"
                    :type="interaction.showNew ? 'text' : 'password'"
                    autocomplete="new-password"
                    size="lg"
                    class="w-full"
                    :disabled="interaction.savingPassword"
                    :ui="{ base: 'min-h-11' }"
                  >
                    <template #trailing>
                      <UButton
                        type="button"
                        :icon="interaction.showNew ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        @click="interaction.showNew = !interaction.showNew"
                      />
                    </template>
                  </UInput>
                </UFormField>

                <UFormField
                  :label="$t('account.confirm_new_password')"
                  name="confirmPassword"
                  required
                  :ui="{ label: 'text-sm font-semibold text-highlighted' }"
                >
                  <UInput
                    v-model="passwordState.confirmPassword"
                    type="password"
                    autocomplete="new-password"
                    size="lg"
                    class="w-full"
                    :disabled="interaction.savingPassword"
                    :ui="{ base: 'min-h-11' }"
                  />
                </UFormField>

                <UButton
                  type="submit"
                  :label="$t('common.update_password')"
                  icon="i-lucide-key-round"
                  size="lg"
                  block
                  :loading="interaction.savingPassword"
                  class="min-h-11"
                />
              </UForm>

              <div class="space-y-3">
                <h2 class="text-sm font-bold text-highlighted">{{ $t("account.sessions") }}</h2>

                <dl
                  class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default text-sm"
                >
                  <div
                    v-if="sessionStarted"
                    class="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <dt class="text-muted">{{ $t("account.current_session") }}</dt>
                    <dd class="font-semibold text-highlighted">
                      {{ $t("account.signed_in") }} {{ sessionStarted }}
                    </dd>
                  </div>

                  <div class="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <dt class="text-muted">{{ $t("account.sign_in_method") }}</dt>
                    <dd class="font-semibold text-highlighted">
                      {{ $t("account.email_password") }}
                    </dd>
                  </div>
                </dl>

                <div class="space-y-2">
                  <UButton
                    :label="$t('common.sign_out')"
                    icon="i-lucide-log-out"
                    color="neutral"
                    variant="outline"
                    size="lg"
                    block
                    :loading="interaction.signOutMode === 'one'"
                    :disabled="!!interaction.signOutMode"
                    class="min-h-11"
                    @click="signOutCurrentDevice"
                  />

                  <UButton
                    :label="$t('account.sign_out_all_devices')"
                    icon="i-lucide-monitor-smartphone"
                    color="error"
                    variant="soft"
                    size="lg"
                    block
                    :loading="interaction.signOutMode === 'all'"
                    :disabled="!!interaction.signOutMode"
                    class="min-h-11"
                    @click="signOutAllDevices"
                  />
                </div>
              </div>
            </template>

            <template v-else-if="view === 'notifications'">
              <div
                v-if="pushConfigured"
                class="flex items-center justify-between gap-3 rounded-xl border border-default bg-default px-3.5 py-3"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t("notifications.push_label") }}
                  </p>
                  <p class="text-xs text-muted">{{ pushStatus }}</p>
                </div>
                <USwitch
                  :model-value="pushEnabled"
                  :loading="pushLoading"
                  :disabled="pushLoading || pushBlocked || !pushSupported"
                  @update:model-value="onTogglePush"
                />
              </div>

              <div class="rounded-xl border border-default bg-default">
                <div class="border-b border-default px-3.5 py-2.5">
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t("notifications.preferences_title") }}
                  </p>
                </div>
                <div class="divide-y divide-default">
                  <div
                    v-for="row in preferenceRows"
                    :key="row.key"
                    class="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div class="min-w-0 space-y-0.5">
                      <p class="text-sm font-medium text-highlighted">{{ row.label }}</p>
                      <p class="text-xs text-muted">{{ row.hint }}</p>
                    </div>
                    <USwitch
                      :model-value="preferences[row.key]"
                      :loading="savingPreference === row.key"
                      :disabled="Boolean(savingPreference)"
                      @update:model-value="(value) => onTogglePreference(row.key, value)"
                    />
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>

        <footer
          v-if="view === 'profile' && account"
          class="shrink-0 border-t border-default bg-default px-5 py-4"
        >
          <UButton
            type="submit"
            :form="profileFormId"
            :label="$t('common.save')"
            size="lg"
            block
            :loading="interaction.savingProfile"
            :disabled="!profileDirty"
            class="mx-auto min-h-12 max-w-xl"
          />
        </footer>
      </div>

      <UDrawer
        v-model:open="languageDrawerOpen"
        :title="$t('account.select_language')"
        :ui="{
          content: 'rounded-t-2xl',
          container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
          title: 'text-lg font-bold text-highlighted',
        }"
      >
        <template #body>
          <div class="divide-y divide-default">
            <button
              v-for="option in languageOptions"
              :key="option.code"
              type="button"
              class="flex min-h-13 w-full items-center justify-between gap-3 py-3 text-start text-base font-medium text-highlighted"
              @click="selectLanguage(option.code)"
            >
              <span :lang="option.code">{{ option.label }}</span>
              <span
                class="flex size-5.5 shrink-0 items-center justify-center rounded-full border-2"
                :class="locale === option.code ? 'border-primary' : 'border-accented'"
              >
                <span v-if="locale === option.code" class="size-2.5 rounded-full bg-primary" />
              </span>
            </button>
          </div>
        </template>
      </UDrawer>
    </template>
  </USlideover>
</template>
