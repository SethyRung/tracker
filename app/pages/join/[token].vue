<script setup lang="ts">
definePageMeta({
  layout: "room",
});

const { t } = useI18n();

type InvitePreview = {
  room: { id: string; name: string; usdEnabled: boolean; khrEnabled: boolean };
  inviterName: string | null;
  members: Array<{ name: string }>;
  role: "admin" | "member";
  alreadyMember: boolean;
};

const route = useRoute();
const toast = useToast();
const { user, fetchSession } = useUserSession();
const { refresh } = useRoomMemberships();
const lastRoomId = useLastRoomId();

const token = computed(() => (route.params.token as string | undefined) ?? "");
const submitting = ref(false);
const joinOpen = ref(false);

const { data, status } = await useFetch(() => `/api/rooms/invites/${token.value}`);

const preview = computed(() =>
  isSuccessResponse<InvitePreview>(data.value) ? data.value.data : null,
);
const errorMessage = computed(() =>
  data.value && !isSuccessResponse(data.value) ? data.value.status.message : "",
);
const loading = computed(() => status.value === "pending");

const roomInitial = computed(
  () => [...(preview.value?.room.name.trim() ?? "")][0]?.toUpperCase() || "?",
);

const memberSummary = computed(() => {
  const members = preview.value?.members ?? [];
  const count = t("rooms.member_count", members.length);
  const names = members
    .map((member) => member.name.trim().split(/\s+/)[0])
    .filter((name) => name && name !== "Member");
  if (!names.length) {
    return count;
  }
  const shown = names.slice(0, 3).join(", ");
  const extra = names.length > 3 ? ` +${names.length - 3}` : "";
  return `${count} · ${shown}${extra}`;
});

const currencies = computed(() => {
  const room = preview.value?.room;
  if (!room) {
    return [];
  }
  return [
    ...(room.usdEnabled ? (["USD"] as const) : []),
    ...(room.khrEnabled ? (["KHR"] as const) : []),
  ];
});

const accountName = computed(
  () => user.value?.name?.trim() || user.value?.email?.trim() || t("common.account"),
);

const accountEmail = computed(() =>
  user.value?.name?.trim() && user.value?.email?.trim() ? user.value.email.trim() : "",
);

const userInitials = computed(() =>
  accountName.value
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase(),
);

useHead({
  title: () =>
    preview.value
      ? `${t("members.join_room", { room: preview.value.room.name })} · Tracker`
      : `${t("rooms.join_room")} · Tracker`,
});

async function onAccept() {
  const invite = preview.value;
  if (!invite || submitting.value) {
    return;
  }
  if (invite.alreadyMember) {
    lastRoomId.value = invite.room.id;
    await navigateTo(`/rooms/${invite.room.id}`);
    return;
  }

  submitting.value = true;
  try {
    const res = await $fetch("/api/rooms/join", {
      method: "POST",
      body: { token: token.value },
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }

    lastRoomId.value = res.data.roomId;
    await Promise.all([fetchSession({ force: true }), refresh()]);
    await navigateTo(`/rooms/${res.data.roomId}`);
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: error instanceof Error ? error.message : t("rooms.could_not_join_this_room"),
    });
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <template v-if="loading">
      <div class="flex-1 space-y-6 px-4 pt-8 pb-6">
        <div class="space-y-3">
          <div class="flex items-center gap-3.5">
            <USkeleton class="size-12 shrink-0 rounded-lg" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-3 w-36" />
              <USkeleton class="h-7 w-48" />
            </div>
          </div>
          <USkeleton class="h-4 w-64" />
        </div>

        <div class="divide-y divide-default rounded-lg border border-default">
          <div
            v-for="index in 3"
            :key="index"
            class="flex items-center justify-between gap-4 px-4 py-3.5"
          >
            <USkeleton class="h-4 w-20" />
            <USkeleton class="h-4 w-28" />
          </div>
        </div>

        <div class="flex items-center gap-3 rounded-lg border border-default bg-muted px-3.5 py-3">
          <USkeleton class="size-8 shrink-0 rounded-full" />
          <div class="flex-1 space-y-1.5">
            <USkeleton class="h-4 w-40" />
            <USkeleton class="h-3 w-32" />
          </div>
        </div>
      </div>

      <div
        class="sticky bottom-0 border-t border-default bg-default px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <USkeleton class="h-13 w-full rounded-md" />
      </div>
    </template>

    <template v-else-if="!preview">
      <div class="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <div class="grid size-16 place-items-center rounded-2xl bg-muted text-toned">
          <UIcon name="i-lucide-link-2-off" class="size-7" />
        </div>
        <h1 class="mt-5 font-serif text-2xl font-bold tracking-tight text-highlighted">
          {{ $t("rooms.invite_unavailable") }}
        </h1>
        <p class="mt-2 max-w-xs text-sm text-muted">
          {{ errorMessage || $t("rooms.invite_link_invalid") }}
        </p>
      </div>

      <div
        class="sticky bottom-0 space-y-2 border-t border-default bg-default px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <UButton
          :label="$t('rooms.enter_another_code')"
          size="lg"
          block
          class="min-h-11"
          @click="joinOpen = true"
        />
        <UButton
          :label="$t('rooms.back_to_rooms')"
          color="neutral"
          variant="outline"
          size="lg"
          block
          class="min-h-12"
          to="/rooms"
        />
      </div>
    </template>

    <template v-else>
      <div class="flex-1 space-y-6 px-4 pt-8 pb-6">
        <div class="space-y-3">
          <div class="flex items-center gap-3.5">
            <UAvatar
              :text="roomInitial"
              size="xl"
              :ui="{
                root: 'size-12 shrink-0 rounded-lg bg-muted ring-1 ring-default',
                fallback: 'text-lg font-bold text-highlighted',
              }"
            />
            <div class="min-w-0 flex-1">
              <p class="font-sans text-xs font-semibold tracking-wider text-toned uppercase">
                {{ $t("rooms.household_invitation") }}
              </p>
              <h1
                class="mt-0.5 font-serif text-2xl leading-tight font-bold tracking-tight wrap-anywhere text-highlighted"
              >
                {{ preview.room.name }}
              </h1>
            </div>
          </div>

          <p class="text-sm text-muted">
            {{
              preview.inviterName
                ? $t("rooms.invited_by_to_share", { name: preview.inviterName })
                : $t("rooms.you_ve_been_invited_to_share_household_expenses")
            }}
          </p>
        </div>

        <dl class="divide-y divide-default rounded-lg border border-default bg-default">
          <div class="flex items-center justify-between gap-4 px-4 py-3.5">
            <dt class="shrink-0 text-sm text-muted">{{ $t("rooms.roommates") }}</dt>
            <dd class="text-right text-sm font-medium text-highlighted">{{ memberSummary }}</dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-3.5">
            <dt class="shrink-0 text-sm text-muted">{{ $t("rooms.ledgers") }}</dt>
            <dd class="flex items-center gap-1.5">
              <UBadge
                v-for="code in currencies"
                :key="code"
                :label="code"
                color="neutral"
                variant="outline"
                class="font-sans"
              />
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 px-4 py-3.5">
            <dt class="shrink-0 text-sm text-muted">{{ $t("rooms.your_role") }}</dt>
            <dd>
              <UBadge
                :label="$t(preview.role === 'admin' ? 'rooms.admin' : 'common.member')"
                color="neutral"
                variant="subtle"
                class="font-sans"
              />
            </dd>
          </div>
        </dl>

        <div class="space-y-2">
          <div
            class="flex items-center gap-3 rounded-lg border border-default bg-muted px-3.5 py-3"
          >
            <UAvatar :src="user?.image || undefined" :text="userInitials" size="md" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-highlighted">
                {{
                  preview.alreadyMember
                    ? $t("rooms.already_a_member")
                    : $t("rooms.joining_as", { name: accountName })
                }}
              </p>
              <p v-if="accountEmail" class="truncate text-xs text-muted">{{ accountEmail }}</p>
            </div>
          </div>

          <p v-if="!preview.alreadyMember" class="px-0.5 text-xs text-muted">
            {{ $t("rooms.join_profile_hint") }}
          </p>
        </div>
      </div>

      <div
        class="sticky bottom-0 space-y-2 bg-default px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <UButton
          :label="preview.alreadyMember ? $t('rooms.open_room') : $t('rooms.accept_and_join')"
          size="lg"
          block
          class="min-h-11"
          :loading="submitting"
          @click="onAccept"
        />
        <UButton
          :label="$t(preview.alreadyMember ? 'rooms.back_to_rooms' : 'rooms.decline_invitation')"
          color="neutral"
          variant="ghost"
          size="lg"
          block
          to="/rooms"
        />
      </div>
    </template>

    <JoinRoom v-model:open="joinOpen" />
  </div>
</template>
