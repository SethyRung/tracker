<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";
import { normalizePhone } from "#shared/utils/contact";

const { t, locale } = useI18n();

useHead({ title: "Account Settings · Tricker" });

const { user, session, fetchSession, signOut, updateUser } = useUserSession();
const { rooms } = useRoomMemberships();
const revokeSessions = useAuthClientAction((client) => client.revokeSessions);
const toast = useToast();

const { data, status, refresh } = useFetch("/api/account");
const account = computed(() => (isSuccessResponse(data.value) ? data.value.data : null));

const nameSchema = z.object({
  name: z
    .string(t("common.name_is_required"))
    .trim()
    .min(1, t("common.name_is_required"))
    .max(80, t("common.keep_it_under_80_characters")),
  phone: z
    .string()
    .refine(
      (value) => !value || !!normalizePhone(value),
      t("common.use_an_international_phone_number"),
    ),
});
type NameSchema = z.output<typeof nameSchema>;

const nameState = reactive<NameSchema>({ name: "", phone: "" });
const interaction = reactive({
  savingName: false,
  savingPassword: false,
  avatarAction: null as "upload" | "remove" | null,
  showCurrent: false,
  showNew: false,
  signingOut: false,
});

watch(
  () => account.value,
  (value) => {
    if (value) {
      nameState.name = value.name;
      nameState.phone = value.phone ?? "";
    }
  },
  { immediate: true, flush: "sync" },
);

const profile = computed(() => {
  const memberships = (account.value?.memberships ?? []).map((membership) => ({
    ...membership,
    role: rooms.value.find((room) => room.id === membership.roomId)?.role,
  }));
  return {
    nameDirty:
      nameState.name.trim() !== (account.value?.name ?? "") ||
      nameState.phone.trim() !== (account.value?.phone ?? ""),
    memberships,
    roomsCountLabel: `${memberships.length} room${memberships.length === 1 ? "" : "s"}`,
    roomsListLabel: memberships.map((membership) => membership.roomName).join(", "),
    memberSince: user.value?.createdAt
      ? toDayJS(new Date(user.value.createdAt).toISOString())
          .tz(PHNOM_PENH_TZ)
          .locale(locale.value)
          .format("MMMM YYYY")
      : null,
    sessionStarted: session.value?.createdAt
      ? toDayJS(new Date(session.value.createdAt).toISOString())
          .tz(PHNOM_PENH_TZ)
          .locale(locale.value)
          .format("MMM D, YYYY")
      : null,
  };
});

const verificationBadge = computed(() => ({
  label: user.value?.emailVerified ? t("account.verified_account") : t("common.email_unverified"),
  icon: user.value?.emailVerified ? "i-lucide-circle-check" : "i-lucide-mail",
  color: user.value?.emailVerified ? ("success" as const) : ("warning" as const),
}));

const passwordVisibility = computed(() => ({
  current: {
    type: interaction.showCurrent ? "text" : "password",
    icon: interaction.showCurrent ? "i-lucide-eye-off" : "i-lucide-eye",
    label: interaction.showCurrent ? t("account.hide_current_password") : t("account.show_current_password"),
  },
  next: {
    type: interaction.showNew ? "text" : "password",
    icon: interaction.showNew ? "i-lucide-eye-off" : "i-lucide-eye",
    label: interaction.showNew ? t("account.hide_new_password") : t("account.show_new_password"),
  },
}));

const MAX_AVATAR_BYTES = 1024 * 1024;
const fileInput = ref<HTMLInputElement | null>(null);

const avatarInitials = computed(() =>
  (account.value?.name ?? "")
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase(),
);

function onPickAvatar(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("account.use_an_image_file"),
      color: "error",
      description: "Avatars must be an image such as JPG, PNG, or WebP.",
    });
    return;
  }
  if (file.size > MAX_AVATAR_BYTES) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("account.image_too_large"),
      color: "error",
      description: "Avatars must be 1 MB or smaller.",
    });
    return;
  }
  void uploadAvatar(file);
}

async function uploadAvatar(file: File) {
  if (interaction.avatarAction) return;
  interaction.avatarAction = "upload";
  try {
    const body = new FormData();
    body.append("avatar", file);
    const res = await $fetch<ApiResponse<{ image: string }>>("/api/account/avatar", {
      method: "POST",
      body,
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    await Promise.all([refresh(), fetchSession({ force: true })]);
    toast.add({ icon: "i-lucide-circle-check", title: t("account.photo_updated"), color: "success" });
  } catch (e) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: e instanceof Error ? e.message : "Could not upload your photo.",
    });
  } finally {
    interaction.avatarAction = null;
  }
}

const passwordSchema = z
  .object({
    currentPassword: z
      .string(t("account.current_password_is_required"))
      .min(1, t("account.current_password_is_required")),
    newPassword: z
      .string(t("account.new_password_is_required"))
      .min(8, t("common.password_must_be_at_least_8_characters"))
      .max(128, t("account.keep_it_under_128_characters")),
    confirmPassword: z
      .string(t("common.please_confirm_your_password"))
      .min(8, t("common.please_confirm_your_password")),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: t("common.passwords_do_not_match"),
    path: ["confirmPassword"],
  });
type PasswordSchema = z.output<typeof passwordSchema>;

const passwordState = reactive<Partial<PasswordSchema>>({
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
});

async function onSaveName(event: FormSubmitEvent<NameSchema>) {
  if (interaction.savingName || !profile.value.nameDirty) return;
  interaction.savingName = true;
  try {
    const res = await $fetch<ApiResponse<{ name: string }>>("/api/account", {
      method: "PATCH",
      body: { name: event.data.name, phone: event.data.phone || null },
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    await Promise.all([refresh(), fetchSession({ force: true })]);
    toast.add({ icon: "i-lucide-circle-check", title: t("account.name_updated"), color: "success" });
  } catch (e) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: getErrorMessage(e, "Could not update your name."),
    });
  } finally {
    interaction.savingName = false;
  }
}

async function onChangePassword(event: FormSubmitEvent<PasswordSchema>) {
  if (interaction.savingPassword) return;
  interaction.savingPassword = true;
  try {
    const res = await $fetch<ApiResponse<{ signedOut: true }>>("/api/account/password", {
      method: "POST",
      body: {
        currentPassword: event.data.currentPassword,
        newPassword: event.data.newPassword,
      },
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    toast.add({ icon: "i-lucide-circle-check", title: t("account.password_changed"), color: "success" });
    await signOut({
      onSuccess: async () => {
        await navigateTo("/");
      },
    });
  } catch (e) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      color: "error",
      description: e instanceof Error ? e.message : "Could not change your password.",
    });
  } finally {
    interaction.savingPassword = false;
  }
}

async function removeAvatar() {
  if (interaction.avatarAction || !account.value?.image) return;
  interaction.avatarAction = "remove";
  try {
    await updateUser({ image: null });
    await Promise.all([refresh(), fetchSession({ force: true })]);
    toast.add({ title: t("account.photo_removed"), icon: "i-lucide-circle-check", color: "success" });
  } catch (e) {
    toast.add({
      title: t("account.could_not_remove_photo"),
      color: "error",
      description: e instanceof Error ? e.message : t("common.please_try_again"),
    });
  } finally {
    interaction.avatarAction = null;
  }
}

async function signOutAllDevices() {
  if (interaction.signingOut) return;
  interaction.signingOut = true;
  try {
    await revokeSessions.execute();
    if (revokeSessions.status.value !== "success") {
      throw new Error(revokeSessions.error.value?.message ?? "Could not sign out all devices.");
    }
    await signOut({
      onSuccess: async () => {
        await navigateTo("/");
      },
    });
  } catch (e) {
    toast.add({
      title: t("account.could_not_sign_out_all_devices"),
      color: "error",
      description: e instanceof Error ? e.message : t("common.please_try_again"),
    });
  } finally {
    interaction.signingOut = false;
  }
}
</script>

<template>
  <UContainer class="max-w-6xl space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4 border-b border-default pb-6">
      <div class="space-y-2">
        <p class="text-xs font-medium tracking-wider text-muted uppercase">
          {{ $t("account.user_settings") }}
        </p>
        <h1 class="font-serif text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
          {{ $t("account.account_profile_security") }}
        </h1>
        <p class="text-sm text-muted">
          {{ $t("account.manage_your_public_profile_household_nicknames_and_password") }}
        </p>
      </div>
      <UBadge
        :label="verificationBadge.label"
        :icon="verificationBadge.icon"
        :color="verificationBadge.color"
        variant="subtle"
        class="rounded-full"
      />
    </div>

    <div v-if="status === 'pending' && !account" class="grid gap-6 lg:grid-cols-3">
      <USkeleton class="h-96 rounded-xl lg:col-span-2" />
      <USkeleton class="h-64 rounded-xl" />
    </div>
    <UEmpty
      v-else-if="!account"
      icon="i-lucide-user"
      :title="$t('account.account_unavailable')"
      :description="$t('account.we_could_not_load_your_profile_please_try_again')"
      :actions="[{ label: 'Try again', onClick: () => refresh() }]"
    />
    <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div class="space-y-6 lg:col-span-2">
        <UCard class="rounded-xl" :ui="{ body: 'p-5 sm:p-6' }">
          <UForm :schema="nameSchema" :state="nameState" class="space-y-6" @submit="onSaveName">
            <div class="space-y-1">
              <h2 class="font-semibold text-highlighted">{{ $t("account.identity") }}</h2>
              <p class="text-sm text-muted">
                {{ $t("account.your_public_name_and_profile_picture_across_all_households") }}
              </p>
            </div>

            <div class="flex items-center gap-5">
              <UAvatar
                :src="account.image ?? undefined"
                :alt="account.name"
                :text="avatarInitials"
                size="3xl"
                class="shrink-0 ring-4 ring-muted"
              />
              <div class="space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    :label="$t('account.upload_photo')"
                    icon="i-lucide-upload"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    :loading="interaction.avatarAction === 'upload'"
                    :disabled="!!interaction.avatarAction"
                    @click="fileInput?.click()"
                  />
                  <UButton
                    v-if="account.image"
                    :label="$t('common.remove')"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    :loading="interaction.avatarAction === 'remove'"
                    :disabled="!!interaction.avatarAction"
                    @click="removeAvatar"
                  />
                </div>
                <p class="text-xs text-muted">{{ $t("account.jpg_png_or_webp_max_1_mb") }}</p>
                <input
                  ref="fileInput"
                  type="file"
                  accept="image/*"
                  :aria-label="$t('account.upload_profile_photo')"
                  class="sr-only"
                  @change="onPickAvatar"
                />
              </div>
            </div>

            <UFormField
              :label="$t('common.email')"
              name="email"
              :help="$t('account.your_email_is_used_to_sign_in_and_cannot_be_changed_here')"
            >
              <UInput
                :model-value="account.email"
                type="email"
                icon="i-lucide-lock"
                readonly
                class="w-full sm:max-w-md"
                size="lg"
              />
            </UFormField>
            <UFormField :label="$t('account.display_name')" name="name" required>
              <UInput
                v-model="nameState.name"
                autocomplete="name"
                :maxlength="80"
                class="w-full sm:max-w-md"
                size="lg"
                :disabled="interaction.savingName"
              />
            </UFormField>
            <UFormField
              :label="$t('common.phone_number')"
              name="phone"
              :description="$t('common.include_the_country_code_for_example_855')"
            >
              <UInput
                v-model="nameState.phone"
                type="tel"
                autocomplete="tel"
                placeholder="+855 12 345 678"
                class="w-full sm:max-w-md"
                size="lg"
                :disabled="interaction.savingName"
              />
            </UFormField>
            <UButton
              type="submit"
              :label="$t('account.save_changes')"
              icon="i-lucide-check"
              :loading="interaction.savingName"
              :disabled="!profile.nameDirty"
              class="w-full justify-center sm:w-auto"
            />
          </UForm>
        </UCard>

        <UCard class="rounded-xl" :ui="{ body: 'space-y-5 p-5 sm:p-6' }">
          <div class="space-y-1">
            <h2 class="font-semibold text-highlighted">{{ $t("account.room_profiles") }}</h2>
            <p class="text-sm text-muted">
              {{ $t("account.customize_your_nickname_and_avatar_color_in_each_household") }}
            </p>
          </div>
          <AccountRoomProfile
            v-for="membership in profile.memberships"
            :key="membership.id"
            :membership="membership"
            @saved="refresh()"
          />
          <div
            v-if="!profile.memberships.length"
            class="rounded-lg border border-dashed border-default p-5 text-center"
          >
            <UIcon name="i-lucide-house" class="size-6 text-muted" />
            <p class="mt-2 text-sm text-muted">
              {{ $t("account.join_a_room_to_set_how_you_appear_to_housemates") }}
            </p>
            <UButton
              to="/rooms"
              :label="$t('account.find_your_household')"
              color="neutral"
              variant="outline"
              class="mt-4"
            />
          </div>
        </UCard>

        <UCard class="rounded-xl" :ui="{ body: 'p-5 sm:p-6' }">
          <UForm
            :schema="passwordSchema"
            :state="passwordState"
            class="space-y-5"
            @submit="onChangePassword"
          >
            <div class="space-y-1">
              <h2 class="font-semibold text-highlighted">{{ $t("account.password_security") }}</h2>
              <p class="text-sm text-muted">
                {{
                  $t("account.you_ll_be_signed_out_after_changing_your_password_and_need_to_sign_in_")
                }}
              </p>
            </div>
            <div class="max-w-md space-y-4">
              <UFormField :label="$t('account.current_password')" name="currentPassword" required>
                <UInput
                  v-model="passwordState.currentPassword"
                  :type="passwordVisibility.current.type"
                  autocomplete="current-password"
                  class="w-full"
                  size="lg"
                  :disabled="interaction.savingPassword"
                >
                  <template #trailing>
                    <UButton
                      type="button"
                      :icon="passwordVisibility.current.icon"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      :aria-label="passwordVisibility.current.label"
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
              >
                <UInput
                  v-model="passwordState.newPassword"
                  :type="passwordVisibility.next.type"
                  autocomplete="new-password"
                  class="w-full"
                  size="lg"
                  :disabled="interaction.savingPassword"
                >
                  <template #trailing>
                    <UButton
                      type="button"
                      :icon="passwordVisibility.next.icon"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      :aria-label="passwordVisibility.next.label"
                      @click="interaction.showNew = !interaction.showNew"
                    />
                  </template>
                </UInput>
              </UFormField>
              <UFormField :label="$t('account.confirm_new_password')" name="confirmPassword" required>
                <UInput
                  v-model="passwordState.confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  class="w-full"
                  size="lg"
                  :disabled="interaction.savingPassword"
                />
              </UFormField>
            </div>
            <UButton
              type="submit"
              :label="$t('common.update_password')"
              icon="i-lucide-key-round"
              color="neutral"
              :loading="interaction.savingPassword"
              class="w-full justify-center sm:w-auto"
            />
          </UForm>
        </UCard>
      </div>

      <aside class="space-y-6">
        <UCard class="rounded-xl" :ui="{ body: 'space-y-5 p-5' }">
          <h2 class="text-xs font-semibold tracking-wider text-muted uppercase">
            {{ $t("account.account_summary") }}
          </h2>
          <dl class="space-y-5 text-sm">
            <div class="space-y-1.5">
              <dt class="text-xs text-muted">{{ $t("account.active_household_rooms") }}</dt>
              <dd class="font-semibold text-highlighted">
                {{ profile.roomsCountLabel }}
              </dd>
              <dd v-if="profile.memberships.length" class="text-xs leading-relaxed text-muted">
                {{ profile.roomsListLabel }}
              </dd>
            </div>
            <div v-if="profile.memberSince" class="space-y-1.5">
              <dt class="text-xs text-muted">{{ $t("account.member_since") }}</dt>
              <dd>{{ profile.memberSince }}</dd>
            </div>
            <div class="space-y-1.5">
              <dt class="text-xs text-muted">{{ $t("account.sign_in_method") }}</dt>
              <dd class="flex items-center gap-2">
                <UIcon name="i-lucide-fingerprint" class="size-4 text-muted" />
                {{ $t("account.email_password") }}
              </dd>
            </div>
            <div v-if="profile.sessionStarted" class="space-y-1.5 border-t border-default pt-5">
              <dt class="text-xs text-muted">{{ $t("account.current_session") }}</dt>
              <dd>{{ $t("account.signed_in") }} {{ profile.sessionStarted }}</dd>
            </div>
          </dl>
        </UCard>
        <UCard class="rounded-xl" :ui="{ body: 'space-y-4 p-5' }">
          <h2 class="flex items-center gap-2 font-semibold text-highlighted">
            <UIcon name="i-lucide-monitor-smartphone" class="size-5 text-muted" />
            {{ $t("account.active_sessions") }}
          </h2>
          <p class="text-sm leading-relaxed text-muted">
            {{ $t("account.lost_a_device_or_signed_in_on_a_shared_computer_sign_out_everywhere_in") }}
          </p>
          <UButton
            :label="$t('account.sign_out_all_devices')"
            icon="i-lucide-log-out"
            color="neutral"
            variant="outline"
            block
            :loading="interaction.signingOut"
            @click="signOutAllDevices"
          />
        </UCard>
        <p class="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted">
          <UIcon name="i-lucide-shield-check" class="size-4 shrink-0" />
          {{ $t("account.your_households_stay_separate_roommates_can_only_see_expenses_in_rooms") }}
        </p>
      </aside>
    </div>
  </UContainer>
</template>
