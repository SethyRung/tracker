<script lang="ts">
type MemberRow = {
  id: string;
  roomId: string;
  userId: string | null;
  role: string;
  nickname: string | null;
  userName: string;
  email: string;
  contactPhone: string | null;
  emailDisplay: string;
  avatarUrl: string | null;
  color: string | null;
  sharePercentBps: number | null;
  joinedAt: Date | string;
  leftAt: Date | string | null;
  isActive: boolean;
  name: string;
  initials: string;
  isYou: boolean;
  canEdit: boolean;
  canRemove: boolean;
  avatarUi: { readonly root: string; readonly fallback: string };
  joinedLabel: string;
  positions: Array<{
    currency: Currency;
    balance: number | null;
    formatted: string;
    colorClass: string;
  }>;
  roleLabel: string;
  roleColor: "primary" | "neutral";
  actions: DropdownMenuItem[];
};
</script>

<script setup lang="ts">
import type { DropdownMenuItem, TableColumn } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";

const { t, locale } = useI18n();

useHead({ title: "Members · Tracker" });

const { roomId } = useScopedRoom();
const { currentRoom, currentRole } = useRoomMemberships();
const { user } = useUserSession();
const toast = useToast();
const currentMonth = monthKey();

const filters = reactive({ search: "" });

const roomName = computed(() => currentRoom.value?.name ?? "this room");

const permissions = computed(() => ({
  isAdmin: currentRole.value === "admin",
  canInvite: currentRole.value === "admin" && user.value?.emailVerified !== false,
}));

const inviteTooltip = computed(() =>
  permissions.value.canInvite ? undefined : t("common.verify_your_email_to_invite_roommates"),
);

const AVATAR_UI = {
  you: { root: "bg-inverted", fallback: "text-inverted" },
  other: { root: "bg-accented", fallback: "text-default" },
} as const;

function signedMoney(amountMinor: number, currency: Currency) {
  const formatted = formatMoney({ amount_minor: amountMinor, currency });
  return amountMinor > 0 ? `+${formatted}` : formatted;
}

const {
  data: membersData,
  pending,
  status,
  refresh: refreshMembers,
} = useLazyFetch(() => `/api/rooms/${roomId.value}/members`);
const { data: overviewData, refresh: refreshOverview } = useLazyFetch(
  () => `/api/rooms/${roomId.value}/overview`,
  { query: { month: currentMonth } },
);

const currencies = computed(() =>
  (
    [
      !currentRoom.value || currentRoom.value.usdEnabled ? "USD" : null,
      !currentRoom.value || currentRoom.value.khrEnabled ? "KHR" : null,
    ] as const
  ).filter((currency): currency is Currency => currency !== null),
);

const directory = computed(() => {
  if (!isSuccessResponse(membersData.value)) return;
  const members = membersData.value.data;

  const settlement = isSuccessResponse(overviewData.value)
    ? overviewData.value.data.settlement
    : null;

  const rows: MemberRow[] = members
    .map((member) => {
      const name = member.nickname || member.userName || "Roommate";
      const isYou = member.userId === user.value?.id;
      const canEdit = permissions.value.isAdmin || isYou;
      const canRemove = permissions.value.isAdmin && !isYou;

      const positions = currencies.value.map((currency) => {
        const plan = settlement ? (currency === "USD" ? settlement.usd : settlement.khr) : null;
        const balance = plan
          ? (plan.members.find((m) => m.membershipId === member.id)?.balance ?? 0)
          : null;
        return {
          currency,
          balance,
          formatted: balance == null ? "—" : signedMoney(balance, currency),
          colorClass:
            balance == null || balance === 0
              ? "text-muted"
              : balance > 0
                ? "text-success"
                : "text-error",
        };
      });

      const row: MemberRow = {
        ...member,
        name,
        emailDisplay: member.email || "—",
        initials: payerInitials(name),
        isYou,
        canEdit,
        canRemove,
        avatarUi: isYou ? AVATAR_UI.you : AVATAR_UI.other,
        joinedLabel: toDayJS(member.joinedAt)
          .tz(PHNOM_PENH_TZ)
          .locale(locale.value)
          .format("MMM DD, YYYY"),
        positions,
        roleLabel: !member.userId
          ? t("members.not_joined")
          : member.role === "admin"
            ? "Admin"
            : t("common.member"),
        roleColor: member.role === "admin" ? ("primary" as const) : ("neutral" as const),
        actions: [],
      };

      if (canEdit) {
        row.actions.push({
          label: row.userId ? t("members.edit_nickname") : t("members.edit_roommate"),
          icon: "i-lucide-pencil",
          onSelect: () => openNickname(row),
        });
      }
      if (canRemove) {
        row.actions.push({
          label: t("common.remove"),
          icon: "i-lucide-trash",
          color: "error",
          onSelect: () => {
            interaction.memberToRemove = row;
          },
        });
      }

      if (permissions.value.isAdmin && !row.userId) {
        row.actions.push({
          label: t("members.merge_with_roommate"),
          icon: "i-lucide-merge",
          onSelect: () => {
            interaction.memberToMerge = row;
          },
        });
      }

      return row;
    })
    .sort(
      (a, b) =>
        Number(b.isYou) - Number(a.isYou) || String(a.joinedAt).localeCompare(String(b.joinedAt)),
    );

  return { rows };
});

const visible = computed(() => {
  const search = filters.search.trim().toLowerCase();
  const rows = (directory.value?.rows ?? []).filter(
    (row) =>
      !search ||
      [row.name, row.userName, row.email].some((value) => value.toLowerCase().includes(search)),
  );
  return { rows };
});

const emptyState = computed(() => {
  const hasMembers = (directory.value?.rows.length ?? 0) > 0;
  return {
    title: hasMembers ? t("members.no_matching_roommates") : t("members.no_roommates_yet"),
    description: hasMembers
      ? t("members.try_another_name_or_email")
      : t("members.invite_a_roommate_to_share_this_room"),
    canClear: hasMembers,
  };
});

const interaction = shallowReactive({
  editing: null as MemberRow | null,
  nicknameOpen: false,
  placeholderOpen: false,
  inviteOpen: false,
  actionsOpen: false,
  actionMember: null as MemberRow | null,
  memberToRemove: null as MemberRow | null,
  memberToMerge: null as MemberRow | null,
  get removeOpen(): boolean {
    return this.memberToRemove !== null;
  },
  set removeOpen(open: boolean) {
    if (!open) this.memberToRemove = null;
  },
  get mergeOpen(): boolean {
    return this.memberToMerge !== null;
  },
  set mergeOpen(open: boolean) {
    if (!open) this.memberToMerge = null;
  },
});

const removeTitle = computed(() => `Remove ${interaction.memberToRemove?.name ?? "roommate"}?`);

function openNickname(row: MemberRow) {
  if (!row.canEdit) return;
  interaction.editing = row;
  if (row.userId) interaction.nicknameOpen = true;
  else interaction.placeholderOpen = true;
}

const actionItems = computed(() => interaction.actionMember?.actions ?? []);
const actionMemberDescription = computed(() => {
  const member = interaction.actionMember;
  if (!member) return undefined;
  return member.emailDisplay === "—"
    ? member.roleLabel
    : `${member.roleLabel} · ${member.emailDisplay}`;
});

function openMemberActions(row: MemberRow) {
  if (!row.actions.length) return;
  interaction.actionMember = row;
  interaction.actionsOpen = true;
}

function onMemberActionsLeave() {
  if (!interaction.actionsOpen) interaction.actionMember = null;
}

watch(roomId, () => {
  filters.search = "";
  interaction.nicknameOpen = false;
  interaction.placeholderOpen = false;
  interaction.inviteOpen = false;
  interaction.actionsOpen = false;
  interaction.actionMember = null;
  interaction.memberToRemove = null;
  interaction.memberToMerge = null;
});

watch(
  () => interaction.nicknameOpen,
  (open) => {
    if (!open) interaction.editing = null;
  },
);

watch(
  () => interaction.placeholderOpen,
  (open) => {
    if (!open) interaction.editing = null;
  },
);

watch(
  () => status.value === "error" || (status.value === "success" && !directory.value),
  (failed) => {
    if (!failed || import.meta.server) return;
    toast.add({
      title: t("members.could_not_load_members"),
      description: t("common.your_room_data_is_unavailable_please_try_again"),
      duration: 0,
      color: "error",
      icon: "i-lucide-circle-alert",
      actions: [
        {
          label: t("common.try_again"),
          color: "error",
          variant: "outline",
          onClick: () => refreshMembers(),
        },
      ],
    });
  },
  { immediate: true },
);

async function refreshAll() {
  await Promise.all([refreshMembers(), refreshOverview()]);
}

async function onRemoveMember(close: () => void) {
  const member = interaction.memberToRemove;
  if (!member || !member.canRemove) return;
  try {
    const res = await $fetch<ApiResponse<unknown>>(
      `/api/rooms/${roomId.value}/members/${member.id}`,
      {
        method: "DELETE",
      },
    );
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    close();
    await refreshAll();
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("members.roommate_removed"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      title: t("members.could_not_remove_roommate"),
      description: getErrorMessage(error, "Please try again."),
      color: "error",
    });
  }
}

const columns: TableColumn<MemberRow>[] = [
  { id: "member", header: t("common.member") },
  { id: "email", header: t("common.email") },
  { id: "role", header: t("members.role") },
  { id: "joined", header: t("members.joined") },
  {
    id: "position",
    header: t("members.position"),
    meta: { class: { th: "text-right", td: "text-right" } },
  },
  {
    id: "actions",
    header: t("common.actions"),
    meta: { class: { th: "text-right", td: "text-right" } },
  },
];
</script>

<template>
  <UContainer class="max-w-6xl space-y-5">
    <div
      class="flex flex-col justify-between gap-4 border-b border-default pb-5 lg:flex-row lg:items-end"
    >
      <div class="min-w-0 space-y-1.5">
        <p class="flex items-center gap-2 font-sans text-xs tracking-wider text-muted uppercase">
          {{ $t("common.household") }} <span>·</span>
          <span class="truncate normal-case">{{ roomName }}</span>
        </p>
        <h1 class="font-serif text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
          {{ $t("common.members") }}
        </h1>
        <i18n-t
          keypath="members.roommates_in_room_description"
          tag="p"
          class="max-w-lg text-sm text-muted"
        >
          <template #room>
            <span class="font-medium text-default">{{ roomName }}</span>
          </template>
        </i18n-t>
      </div>

      <div v-if="permissions.isAdmin" class="hidden gap-2 lg:flex">
        <UButton
          icon="i-lucide-plus"
          :label="$t('members.add_roommate')"
          color="neutral"
          variant="outline"
          @click="
            interaction.editing = null;
            interaction.placeholderOpen = true;
          "
        />
        <UTooltip :text="inviteTooltip">
          <div class="hidden lg:inline-flex">
            <UButton
              icon="i-lucide-user-plus"
              :label="$t('common.invite_roommate')"
              :disabled="!permissions.canInvite"
              @click="interaction.inviteOpen = true"
            />
          </div>
        </UTooltip>
      </div>
    </div>

    <div v-if="!directory && (pending || status === 'pending')" class="space-y-5" role="status">
      <USkeleton class="h-10 w-full rounded-lg sm:w-56" />
      <USkeleton class="h-80 rounded-lg" />
    </div>

    <template v-else-if="directory">
      <div class="flex items-center gap-2 sm:justify-end">
        <UInput
          v-model="filters.search"
          icon="i-lucide-search"
          :placeholder="$t('members.filter_members_or_emails')"
          class="min-w-0 flex-1 sm:w-56 sm:flex-none"
        />
        <UButton
          v-if="permissions.isAdmin"
          icon="i-lucide-plus"
          :label="$t('common.add')"
          color="neutral"
          variant="outline"
          class="lg:hidden"
          @click="
            interaction.editing = null;
            interaction.placeholderOpen = true;
          "
        />
        <UTooltip v-if="permissions.isAdmin" :text="inviteTooltip">
          <div class="inline-flex lg:hidden">
            <UButton
              icon="i-lucide-user-plus"
              :label="$t('members.invite')"
              :disabled="!permissions.canInvite"
              @click="interaction.inviteOpen = true"
            />
          </div>
        </UTooltip>
      </div>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div v-if="!visible.rows.length" class="space-y-3 px-4 py-14 text-center">
          <UIcon name="i-lucide-users" class="size-9 text-dimmed" />
          <h2 class="text-sm font-semibold text-highlighted">{{ emptyState.title }}</h2>
          <p class="text-sm text-muted">{{ emptyState.description }}</p>
          <UButton
            v-if="emptyState.canClear"
            :label="$t('members.clear_search')"
            color="neutral"
            variant="outline"
            @click="filters.search = ''"
          />
        </div>

        <template v-else>
          <ul class="divide-y divide-default lg:hidden">
            <li v-for="row in visible.rows" :key="row.id">
              <component
                :is="row.actions.length ? 'button' : 'div'"
                class="flex w-full items-start gap-2.5 px-3 py-4 text-left not-disabled:active:bg-muted sm:px-5"
                @click="row.actions.length && openMemberActions(row)"
              >
                <UAvatar
                  :src="row.avatarUrl || undefined"
                  :text="row.initials"
                  size="sm"
                  :ui="row.avatarUi"
                />
                <div class="min-w-0 flex-1 space-y-1">
                  <p class="truncate text-sm font-semibold text-highlighted">
                    {{ row.name }}
                    <span v-if="row.isYou" class="font-sans text-xs font-normal text-dimmed">{{
                      $t("common.you_2")
                    }}</span>
                  </p>
                  <p class="truncate font-sans text-xs text-muted">{{ row.emailDisplay }}</p>
                  <p class="font-sans text-[11px] text-dimmed">
                    {{ row.userId ? `Joined ${row.joinedLabel}` : $t("members.not_joined") }}
                  </p>
                </div>
                <div class="max-w-28 shrink-0 space-y-1 text-right">
                  <UBadge
                    :label="row.roleLabel"
                    :color="row.roleColor"
                    variant="subtle"
                    size="sm"
                  />
                  <p
                    v-for="position in row.positions"
                    :key="position.currency"
                    class="truncate font-sans text-[11px] font-semibold tabular-nums"
                    :class="position.colorClass"
                  >
                    {{ position.formatted }}
                  </p>
                </div>
              </component>
            </li>
          </ul>

          <UTable
            :data="visible.rows"
            :columns="columns"
            class="hidden lg:block"
            :watch-options="{ deep: false }"
            :ui="{
              thead: 'bg-muted/50',
              th: 'font-sans text-xs tracking-wider uppercase text-muted',
              td: 'py-4',
              tr: 'hover:bg-muted/50',
            }"
          >
            <template #member-cell="{ row }">
              <div class="flex items-center gap-3">
                <UAvatar
                  :src="row.original.avatarUrl || undefined"
                  :text="row.original.initials"
                  size="sm"
                  :ui="row.original.avatarUi"
                />
                <component
                  :is="row.original.canEdit ? 'button' : 'p'"
                  :type="row.original.canEdit ? 'button' : undefined"
                  class="block max-w-56 truncate text-left font-semibold text-highlighted"
                  :class="{
                    'cursor-pointer hover:underline focus-visible:outline-primary':
                      row.original.canEdit,
                  }"
                  @click="openNickname(row.original)"
                >
                  {{ row.original.name }}
                  <span v-if="row.original.isYou" class="font-sans text-xs font-normal text-dimmed">
                    {{ $t("common.you_2") }}
                  </span>
                </component>
              </div>
            </template>

            <template #email-cell="{ row }">
              <span class="font-sans text-xs text-muted">{{ row.original.emailDisplay }}</span>
            </template>

            <template #role-cell="{ row }">
              <UBadge
                :label="row.original.roleLabel"
                :color="row.original.roleColor"
                variant="subtle"
              />
            </template>

            <template #joined-cell="{ row }">
              <span class="font-sans text-xs text-muted">{{
                row.original.userId ? row.original.joinedLabel : $t("members.not_joined")
              }}</span>
            </template>

            <template #position-cell="{ row }">
              <p
                v-for="position in row.original.positions"
                :key="position.currency"
                class="font-sans text-sm font-semibold tabular-nums"
                :class="position.colorClass"
              >
                {{ position.formatted }}
              </p>
            </template>

            <template #actions-cell="{ row }">
              <UDropdownMenu
                v-if="row.original.actions.length"
                :items="row.original.actions"
                :content="{ align: 'end' }"
              >
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="ghost"
                  :aria-label="$t('members.member_actions')"
                />
              </UDropdownMenu>
            </template>
          </UTable>
        </template>
      </UCard>
    </template>

    <MembersInviteModal
      v-if="permissions.canInvite"
      v-model:open="interaction.inviteOpen"
      :room-id="roomId"
    />

    <NicknameForm
      v-model:open="interaction.nicknameOpen"
      :room-id="roomId"
      :room-name="roomName"
      :member="interaction.editing"
      @refresh="refreshMembers"
    />

    <PlaceholderMemberForm
      v-if="permissions.isAdmin"
      v-model:open="interaction.placeholderOpen"
      :room-id="roomId"
      :member="interaction.editing"
      @refresh="refreshAll"
    />
    <MergeMemberForm
      v-if="permissions.isAdmin"
      v-model:open="interaction.mergeOpen"
      :room-id="roomId"
      :source="interaction.memberToMerge"
      :members="directory?.rows ?? []"
      @refresh="refreshAll"
    />

    <ActionDrawer
      v-model:open="interaction.actionsOpen"
      :title="interaction.actionMember?.name"
      :description="actionMemberDescription"
      :items="actionItems"
      @leave="onMemberActionsLeave"
    />

    <RemoveModal
      v-model:open="interaction.removeOpen"
      :title="removeTitle"
      :description="
        interaction.memberToRemove?.userId
          ? `They'll lose access to this room and can rejoin with a new invite.`
          : 'They will no longer appear in new bills. Their past bills will be kept.'
      "
      :on-delete="onRemoveMember"
    />
  </UContainer>
</template>
