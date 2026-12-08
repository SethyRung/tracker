<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";
import type { buildOverviewSettlement } from "#shared/utils/overview";

const props = defineProps<{
  room: { id: string; name: string; role: RoomRole; usdEnabled: boolean; khrEnabled: boolean };
  monthLabel: string;
  settlement?: ReturnType<typeof buildOverviewSettlement>;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: [] }>();

const { t } = useI18n();
const { user } = useUserSession();
const toast = useToast();
const search = ref("");
const actionOpen = ref(false);
const nicknameOpen = ref(false);
const placeholderOpen = ref(false);
const inviteOpen = ref(false);
const mergeOpen = ref(false);
const removeOpen = ref(false);
const changingRole = ref(false);
const selected = shallowRef<MemberRow | null>(null);

const isAdmin = computed(() => canAdministerRoom(props.room.role));
const {
  data,
  status,
  refresh: refreshMembers,
} = useFetch(`/api/rooms/${props.room.id}/members`, {
  immediate: false,
});

const balanceColumns = computed(() => {
  const columns = [];
  if (props.room.usdEnabled) {
    columns.push({ currency: "USD", plan: props.settlement?.usd } as const);
  }
  if (props.room.khrEnabled) {
    columns.push({ currency: "KHR", plan: props.settlement?.khr } as const);
  }
  return columns.map(({ currency, plan }) => ({
    currency,
    balances: plan && new Map(plan.members.map((member) => [member.membershipId, member.balance])),
  }));
});

const directory = computed(() => {
  if (!isSuccessResponse(data.value)) {
    return;
  }
  return data.value.data
    .map((member) => {
      const name = member.nickname || member.userName || t("common.member");
      const isYou = member.userId !== null && member.userId === user.value?.id;
      return {
        ...member,
        name,
        isYou,
        canManage: canManageRoomMember(props.room.role, member.role),
        roleLabel: t(roomRoleLabel(member.userId ? member.role : null)),
        positions: balanceColumns.value.map(({ currency, balances }) => {
          const balance = balances ? (balances.get(member.id) ?? 0) : null;
          return {
            currency,
            balance,
            formatted:
              balance === null
                ? "—"
                : `${balance > 0 ? "+" : ""}${formatMoney({ amount_minor: roundDisplayMinor(balance, currency), currency })}`,
          };
        }),
      };
    })
    .sort((a, b) => Number(b.isYou) - Number(a.isYou));
});

type MemberRow = NonNullable<typeof directory.value>[number];
const query = computed(() => search.value.trim().toLowerCase());
const visible = computed(() =>
  (directory.value ?? []).filter((member) =>
    [member.name, member.userName, member.email].some((field) =>
      field.toLowerCase().includes(query.value),
    ),
  ),
);
const loadFailed = computed(
  () => status.value === "error" || (status.value === "success" && !directory.value),
);
const actionDescription = computed(() =>
  [selected.value?.roleLabel, selected.value?.email].filter(Boolean).join(" · "),
);

const actions = computed<Array<DropdownMenuItem>>(() => {
  const member = selected.value;
  if (!member || (!member.canManage && !member.isYou)) {
    return [];
  }
  const items: Array<DropdownMenuItem> = [
    {
      label: t(member.userId ? "members.edit_nickname" : "members.edit_roommate"),
      icon: "i-lucide-pencil",
      onSelect: () => {
        if (member.userId) {
          nicknameOpen.value = true;
        } else {
          placeholderOpen.value = true;
        }
      },
    },
  ];
  if (member.canManage && !member.userId) {
    items.push({
      label: t("members.merge_with_roommate"),
      icon: "i-lucide-merge",
      onSelect: () => (mergeOpen.value = true),
    });
  }
  if (member.canManage && member.userId && props.room.role === "owner") {
    const role = member.role === "admin" ? "member" : "admin";
    items.push({
      label: t(role === "admin" ? "members.make_admin" : "members.make_member"),
      icon: role === "admin" ? "i-lucide-shield-check" : "i-lucide-user-round",
      disabled: changingRole.value,
      onSelect: () => changeRole(member.id, role),
    });
  }
  if (member.canManage && !member.isYou) {
    items.push({
      label: t("common.remove"),
      icon: "i-lucide-trash-2",
      color: "error",
      onSelect: () => (removeOpen.value = true),
    });
  }
  return items;
});

function showActions(member: MemberRow) {
  if (!member.canManage && !member.isYou) {
    return;
  }
  selected.value = member;
  actionOpen.value = true;
}

function addRoommate() {
  selected.value = null;
  placeholderOpen.value = true;
}

function refresh() {
  emit("refresh");
  return refreshMembers();
}

async function changeRole(memberId: string, role: "admin" | "member") {
  if (changingRole.value) {
    return;
  }
  changingRole.value = true;
  try {
    const result = await $fetch<ApiResponse<unknown>>(
      `/api/rooms/${props.room.id}/members/${memberId}`,
      { method: "PATCH", body: { role } },
    );
    if (!isSuccessResponse(result)) {
      throw new Error(result.status.message);
    }
    await refresh();
    toast.add({ title: t("members.role_updated"), color: "success" });
  } catch (error) {
    toast.add({
      title: t("members.could_not_update_role"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  } finally {
    changingRole.value = false;
  }
}

async function removeMember(close: () => void) {
  const member = selected.value;
  if (!member?.canManage || member.isYou) {
    return;
  }
  try {
    const result = await $fetch<ApiResponse<unknown>>(
      `/api/rooms/${props.room.id}/members/${member.id}`,
      { method: "DELETE" },
    );
    if (!isSuccessResponse(result)) {
      throw new Error(result.status.message);
    }
    close();
    await refresh();
    toast.add({ title: t("common.removed"), color: "success" });
  } catch (error) {
    toast.add({
      title: t("common.could_not_remove"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      void refreshMembers();
      return;
    }
    search.value = "";
    actionOpen.value = false;
    nicknameOpen.value = false;
    placeholderOpen.value = false;
    inviteOpen.value = false;
    mergeOpen.value = false;
    removeOpen.value = false;
    selected.value = null;
  },
  { immediate: true },
);
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.members')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-4">
        <p class="font-semibold wrap-anywhere text-highlighted">{{ room.name }}</p>

        <UInput
          v-model="search"
          type="search"
          icon="i-lucide-search"
          size="lg"
          class="w-full"
          :placeholder="$t('members.search_members')"
          :aria-label="$t('members.search_members')"
          :ui="{ base: 'min-h-11' }"
        />

        <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p class="text-sm font-semibold text-toned">{{ monthLabel }}</p>
          <p v-if="balanceColumns.length" class="text-sm text-muted">
            {{ $t("members.net_balance") }}
          </p>
        </div>

        <UAlert
          v-if="loadFailed"
          icon="i-lucide-circle-alert"
          color="error"
          variant="subtle"
          :title="$t('common.could_not_load')"
          :actions="[{ label: $t('common.try_again'), onClick: () => refreshMembers() }]"
        />

        <ul v-else-if="!directory" class="divide-y divide-default rounded-xl border border-default">
          <li v-for="index in 3" :key="index" class="flex min-h-18 items-center gap-3 px-3 py-2">
            <USkeleton class="size-10 shrink-0 rounded-xl motion-reduce:animate-none" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-4 w-24 motion-reduce:animate-none" />
              <USkeleton class="h-3 w-14 motion-reduce:animate-none" />
            </div>
            <div class="space-y-2">
              <USkeleton class="h-3 w-14 motion-reduce:animate-none" />
              <USkeleton
                v-if="balanceColumns.length > 1"
                class="h-3 w-14 motion-reduce:animate-none"
              />
            </div>
          </li>
        </ul>

        <ul
          v-else-if="visible.length"
          class="divide-y divide-default overflow-hidden rounded-xl border border-default"
        >
          <li v-for="member in visible" :key="member.id">
            <component
              :is="member.canManage || member.isYou ? 'button' : 'div'"
              :type="member.canManage || member.isYou ? 'button' : undefined"
              class="flex min-h-18 w-full items-center gap-2.5 px-3 py-2.5 text-start sm:gap-3"
              :class="{
                'hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-elevated':
                  member.canManage || member.isYou,
              }"
              @click="showActions(member)"
            >
              <UAvatar
                :src="member.avatarUrl || undefined"
                :text="payerInitials(member.name)"
                size="lg"
                class="shrink-0 rounded-xl"
                :style="
                  member.color
                    ? { backgroundColor: `color-mix(in srgb, ${member.color} 22%, var(--ui-bg))` }
                    : undefined
                "
                :ui="{ fallback: 'font-semibold text-highlighted' }"
              />
              <span class="min-w-0 flex-1 space-y-1">
                <span class="block text-sm font-semibold wrap-anywhere text-highlighted">
                  {{ member.name }}
                  <span v-if="member.isYou">{{ $t("common.you_2") }}</span>
                </span>
                <RoomRoleBadge :role="member.userId ? member.role : null" />
                <span
                  v-if="query && member.email.toLowerCase().includes(query)"
                  class="block text-xs wrap-anywhere text-muted"
                >
                  {{ member.email }}
                </span>
              </span>
              <span
                v-if="member.positions.length"
                class="max-w-2/5 min-w-0 text-end text-sm font-medium tabular-nums"
              >
                <span
                  v-for="position in member.positions"
                  :key="position.currency"
                  class="block wrap-anywhere"
                  :class="
                    position.balance
                      ? position.balance > 0
                        ? 'text-success'
                        : 'text-error'
                      : 'text-muted'
                  "
                  >{{ position.formatted }}</span
                >
              </span>
              <UIcon
                v-if="member.canManage || member.isYou"
                name="i-lucide-chevron-right"
                class="size-4 shrink-0 text-muted"
              />
            </component>
          </li>
        </ul>

        <div v-else class="space-y-2 rounded-xl border border-default px-4 py-8 text-center">
          <p class="text-sm font-semibold text-highlighted">
            {{ $t(query ? "common.no_results" : "common.no_members_yet") }}
          </p>
          <UButton
            v-if="query"
            :label="$t('members.clear_search')"
            variant="ghost"
            @click="search = ''"
          />
        </div>
      </div>

      <ActionDrawer
        v-model:open="actionOpen"
        :title="selected?.name"
        :description="actionDescription"
        :items="actions"
      />
      <NicknameForm
        v-model:open="nicknameOpen"
        :room-id="room.id"
        :room-name="room.name"
        :member="selected"
        @refresh="refresh"
      />
      <PlaceholderMemberForm
        v-if="isAdmin"
        v-model:open="placeholderOpen"
        :room-id="room.id"
        :member="selected"
        @refresh="refresh"
      />
      <MembersInviteModal v-if="isAdmin" v-model:open="inviteOpen" :room-id="room.id" />
      <MergeMemberForm
        v-if="isAdmin"
        v-model:open="mergeOpen"
        :room-id="room.id"
        :source="selected"
        :members="directory ?? []"
        @refresh="refresh"
      />
      <RemoveModal
        v-if="isAdmin"
        v-model:open="removeOpen"
        :title="$t('common.remove_named', { name: selected?.name })"
        :description="
          $t(
            selected?.userId
              ? 'members.remove_joined_description'
              : 'members.remove_placeholder_description',
          )
        "
        :on-delete="removeMember"
      />
    </template>

    <template v-if="isAdmin" #footer>
      <div
        class="mx-auto grid w-full max-w-xl grid-cols-1 gap-2 [@media(max-height:600px)]:grid-cols-2"
      >
        <UButton
          icon="i-lucide-user-plus"
          :label="$t('common.invite_roommates')"
          size="lg"
          block
          class="min-h-11"
          @click="inviteOpen = true"
        />
        <UButton
          icon="i-lucide-plus"
          :label="$t('members.add_roommate')"
          color="neutral"
          variant="outline"
          size="lg"
          block
          class="min-h-11"
          @click="addRoommate"
        />
      </div>
    </template>
  </UModal>
</template>
