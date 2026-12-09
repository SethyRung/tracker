<script setup lang="ts">
import { z } from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const props = defineProps<{
  room: {
    id: string;
    name: string;
    role: RoomRole;
    usdEnabled: boolean;
    khrEnabled: boolean;
    memberCount: number;
  };
  membership?: {
    id: string;
    nickname: string | null;
    color: string | null;
    notificationsMuted?: boolean;
  } | null;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: []; manageMembers: [] }>();

const { t } = useI18n();
const { refresh: refreshRooms } = useRoomMemberships();
const lastRoomId = useLastRoomId();
const toast = useToast();
const { copy } = useClipboard();
const formId = useId();

const schema = computed(() =>
  z.object({
    name: z
      .string(t("rooms.name_your_room"))
      .trim()
      .min(1, t("rooms.name_your_room"))
      .max(80, t("common.max_characters", { max: 80 })),
    currencies: z
      .array(
        z.enum(["USD", "KHR"], t("common.choose_usd_or_khr")),
        t("rooms.pick_at_least_one_currency"),
      )
      .min(1, t("rooms.pick_at_least_one_currency")),
    nickname: z
      .string(t("common.enter_a_nickname_or_leave_it_blank"))
      .trim()
      .max(80, t("common.max_characters", { max: 80 })),
    color: z
      .string(t("account.pick_a_color"))
      .regex(/^#[0-9a-fA-F]{6}$/, t("account.pick_a_color")),
    notificationsMuted: z.boolean(),
  }),
);
type Schema = z.output<typeof schema.value>;

const state = reactive<Schema>({
  name: "",
  currencies: [],
  nickname: "",
  color: MEMBER_COLORS[0],
  notificationsMuted: false,
});
const submitting = ref(false);

const currencyItems = computed(() => [
  {
    value: "USD" as const,
    symbol: "$",
    label: `USD — ${t("rooms.us_dollar")}`,
    description: t("rooms.usd_ledger_hint"),
  },
  {
    value: "KHR" as const,
    symbol: "៛",
    label: `KHR — ${t("rooms.cambodian_riel")}`,
    description: t("rooms.khr_ledger_hint"),
  },
]);

const isAdmin = computed(() => canAdministerRoom(props.room.role));
const isOwner = computed(() => props.room.role === "owner");
const isSoleMember = computed(() => props.room.memberCount === 1);
const canDelete = computed(() => isOwner.value && isSoleMember.value);
const roomDirty = computed(
  () =>
    isAdmin.value &&
    (state.name.trim() !== props.room.name ||
      state.currencies.includes("USD") !== props.room.usdEnabled ||
      state.currencies.includes("KHR") !== props.room.khrEnabled),
);
const profileDirty = computed(
  () =>
    !!props.membership &&
    (state.nickname.trim() !== (props.membership.nickname ?? "") ||
      state.color !== (props.membership.color || MEMBER_COLORS[0]) ||
      state.notificationsMuted !== Boolean(props.membership.notificationsMuted)),
);
const dirty = computed(() => roomDirty.value || profileDirty.value);

function syncFromRoom(
  room: { name: string; usdEnabled: boolean; khrEnabled: boolean },
  membership?: {
    nickname: string | null;
    color: string | null;
    notificationsMuted?: boolean;
  } | null,
) {
  state.name = room.name;
  state.currencies = [
    ...(room.usdEnabled ? (["USD"] as const) : []),
    ...(room.khrEnabled ? (["KHR"] as const) : []),
  ];
  state.nickname = membership?.nickname ?? "";
  state.color = membership?.color || MEMBER_COLORS[0];
  state.notificationsMuted = Boolean(membership?.notificationsMuted);
}

watch(
  [open, () => props.room, () => props.membership],
  ([shown, room, membership]) => {
    if (shown && !submitting.value) {
      syncFromRoom(room, membership);
    }
  },
  { immediate: true, deep: true },
);

function toggleCurrency(code: Currency) {
  if (!isAdmin.value || submitting.value) {
    return;
  }
  if (state.currencies.includes(code)) {
    state.currencies = state.currencies.filter((currency) => currency !== code);
  } else {
    state.currencies = [...state.currencies, code];
  }
}

async function onSubmit(event: FormSubmitEvent<Schema>) {
  if (submitting.value || !dirty.value) {
    return;
  }
  const saveRoom = roomDirty.value;
  const saveProfile = profileDirty.value;
  submitting.value = true;
  try {
    if (saveRoom) {
      const res = await $fetch<ApiResponse<{ name: string }>>(`/api/rooms/${props.room.id}`, {
        method: "PATCH",
        body: {
          name: event.data.name,
          usdEnabled: event.data.currencies.includes("USD"),
          khrEnabled: event.data.currencies.includes("KHR"),
        },
      });
      if (!isSuccessResponse(res)) {
        throw new Error(res.status.message);
      }
    }

    if (saveProfile) {
      const res = await $fetch<ApiResponse<unknown>>(`/api/rooms/${props.room.id}/membership`, {
        method: "PATCH",
        body: {
          nickname: event.data.nickname || null,
          color: event.data.color,
          notificationsMuted: event.data.notificationsMuted,
        },
      });
      if (!isSuccessResponse(res)) {
        throw new Error(res.status.message);
      }
    }

    if (saveRoom) {
      await refreshRooms();
    }
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.saved"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.could_not_save"),
      color: "error",
      description: getErrorMessage(error, t("common.try_again")),
    });
  } finally {
    submitting.value = false;
  }
}

async function copyRoomId() {
  try {
    await copy(props.room.id);
    toast.add({ title: t("common.copied"), icon: "i-lucide-copy", color: "success" });
  } catch {
    toast.add({ title: t("common.could_not_copy"), color: "error" });
  }
}

function onManageMembers() {
  open.value = false;
  emit("manageMembers");
}

async function exitRoom() {
  if (lastRoomId.value === props.room.id) {
    lastRoomId.value = "";
  }
  open.value = false;
  await refreshRooms();
  await navigateTo("/");
}

async function leaveRoom(close: () => void) {
  try {
    const result = await $fetch<ApiResponse<unknown>>(`/api/rooms/${props.room.id}/membership`, {
      method: "DELETE",
    });
    if (!isSuccessResponse(result)) {
      throw new Error(
        result.status.code === ApiResponseCode.InvalidRequest
          ? t("rooms.leave_room_owner_required")
          : result.status.message,
      );
    }
  } catch (error) {
    toast.add({
      title: t("rooms.could_not_leave_room"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
    return;
  }

  close();
  toast.add({ title: t("rooms.left_room"), color: "success" });
  await exitRoom();
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.room_settings')"
    fullscreen
    :dismissible="!submitting"
    close-icon="i-lucide-chevron-left"
    :close="{ disabled: submitting }"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-5">
        <section class="space-y-2 rounded-xl border border-default px-3.5 py-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-highlighted">{{ $t("rooms.your_role") }}</h2>
            <RoomRoleBadge :role="room.role" />
          </div>
          <p class="text-sm text-muted">
            {{ $t(`rooms.${room.role}_permissions`) }}
          </p>
        </section>

        <UForm :id="formId" :schema="schema" :state="state" class="space-y-5" @submit="onSubmit">
          <UFormField
            :label="$t('rooms.room_name')"
            name="name"
            required
            :help="$t('rooms.visible_to_everyone_in_this_household')"
            :ui="{ label: 'text-sm font-semibold text-highlighted' }"
          >
            <UInput
              v-model="state.name"
              icon="i-lucide-house"
              size="lg"
              class="w-full"
              :maxlength="80"
              :disabled="!isAdmin || submitting"
              :ui="{ base: 'min-h-11' }"
            />
          </UFormField>

          <UFormField
            :label="$t('rooms.currency_ledgers')"
            name="currencies"
            required
            :description="$t('rooms.choose_the_currencies_your_household_uses')"
            :ui="{ label: 'text-sm font-semibold text-highlighted' }"
          >
            <div
              class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
            >
              <button
                v-for="item in currencyItems"
                :key="item.value"
                type="button"
                class="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-start hover:bg-muted disabled:cursor-default disabled:hover:bg-default"
                :disabled="!isAdmin || submitting"
                @click="toggleCurrency(item.value)"
              >
                <span class="flex min-w-0 items-center gap-3">
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-lg bg-elevated font-sans text-base font-semibold text-highlighted"
                  >
                    {{ item.symbol }}
                  </span>
                  <span class="min-w-0">
                    <span class="block text-sm font-semibold text-highlighted">
                      {{ item.label }}
                    </span>
                    <span class="block text-xs text-muted">{{ item.description }}</span>
                  </span>
                </span>

                <UCheckbox
                  :model-value="state.currencies.includes(item.value)"
                  :disabled="!isAdmin || submitting"
                  class="pointer-events-none shrink-0"
                />
              </button>
            </div>

            <p class="mt-2 text-xs leading-relaxed text-muted">
              {{
                $t("rooms.usd_and_khr_keep_separate_balances_amounts_are_never_converted_between")
              }}
            </p>
          </UFormField>

          <section v-if="membership" class="space-y-3 border-t border-default pt-4">
            <div class="space-y-0.5">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ $t("account.your_room_profile") }}
              </h2>
              <p class="text-xs text-muted">{{ $t("account.how_you_appear_in_this_room") }}</p>
            </div>

            <div class="space-y-4 rounded-xl border border-default bg-default p-4">
              <UFormField
                :label="$t('account.room_nickname')"
                name="nickname"
                :hint="$t('common.optional')"
                :help="$t('account.leave_blank_to_use_your_account_name')"
                :ui="{ label: 'text-sm font-semibold text-highlighted' }"
              >
                <UInput
                  v-model="state.nickname"
                  size="lg"
                  class="w-full"
                  :placeholder="$t('account.your_account_name')"
                  :maxlength="80"
                  :disabled="submitting"
                  :ui="{ base: 'min-h-11' }"
                />
              </UFormField>

              <UFormField
                :label="$t('account.avatar_accent_color')"
                name="color"
                :ui="{ label: 'text-sm font-semibold text-highlighted' }"
              >
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    v-for="color in MEMBER_COLORS"
                    :key="color"
                    type="button"
                    class="grid size-7 place-items-center rounded-full border border-default"
                    :class="{
                      'ring-highlighted ring-2 ring-offset-2 ring-offset-default':
                        state.color === color,
                    }"
                    :style="{ backgroundColor: color }"
                    :disabled="submitting"
                    @click="state.color = color"
                  >
                    <UIcon
                      v-if="state.color === color"
                      name="i-lucide-check"
                      class="size-4"
                      :class="initialsOnColor(color)"
                    />
                  </button>

                  <UPopover>
                    <UButton
                      icon="i-lucide-palette"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      class="rounded-full"
                      :disabled="submitting"
                    />
                    <template #content>
                      <UColorPicker v-model="state.color" format="hex" class="p-3" />
                    </template>
                  </UPopover>
                </div>
              </UFormField>

              <div class="flex items-center justify-between gap-3 border-t border-default pt-4">
                <div class="min-w-0 space-y-0.5">
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t("notifications.mute_room_label") }}
                  </p>
                  <p class="text-xs text-muted">{{ $t("notifications.mute_room_hint") }}</p>
                </div>
                <USwitch v-model="state.notificationsMuted" :disabled="submitting" />
              </div>
            </div>
          </section>
        </UForm>

        <section class="space-y-2">
          <h2 class="text-sm font-semibold text-toned">{{ $t("rooms.room_details") }}</h2>

          <dl
            class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default text-sm"
          >
            <div class="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt class="shrink-0 text-muted">{{ $t("rooms.room_id") }}</dt>
              <dd class="flex min-w-0 items-center gap-1.5">
                <code
                  class="max-w-44 truncate rounded-md bg-elevated px-2 py-0.5 font-mono text-xs text-toned"
                >
                  {{ room.id }}
                </code>
                <UButton
                  icon="i-lucide-copy"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  @click="copyRoomId"
                />
              </dd>
            </div>

            <div class="flex items-center justify-between gap-3 px-3.5 py-3">
              <dt class="text-muted">{{ $t("rooms.roommates") }}</dt>
              <dd class="flex items-center gap-2 font-medium text-highlighted">
                <span>{{ $t("rooms.active_count", { count: room.memberCount }) }}</span>
                <UButton
                  :label="$t('rooms.manage')"
                  trailing-icon="i-lucide-chevron-right"
                  variant="link"
                  size="xs"
                  class="p-0"
                  @click="onManageMembers"
                />
              </dd>
            </div>
          </dl>
        </section>

        <section v-if="isOwner" class="space-y-3 rounded-xl border border-error/30 bg-default p-4">
          <div class="flex items-center gap-2 text-error">
            <UIcon name="i-lucide-triangle-alert" class="size-4.5 shrink-0" />
            <h2 class="text-sm font-bold">{{ $t("rooms.danger_zone") }}</h2>
          </div>

          <p class="text-xs leading-relaxed text-muted">
            {{ $t("rooms.retire_this_household_so_it_no_longer_appears_in_anyone_s_dashboard_or") }}
          </p>

          <div class="space-y-2 rounded-xl bg-elevated px-3 py-2.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-2">
                <UIcon
                  :name="isSoleMember ? 'i-lucide-check' : 'i-lucide-lock'"
                  class="size-4 shrink-0"
                  :class="isSoleMember ? 'text-success' : 'text-muted'"
                />
                <span :class="isSoleMember ? 'font-medium text-highlighted' : 'text-toned'">
                  {{
                    $t(isSoleMember ? "rooms.sole_resident_met" : "rooms.sole_resident_needed", {
                      count: room.memberCount,
                    })
                  }}
                </span>
              </span>

              <UButton
                v-if="!isSoleMember"
                :label="$t('rooms.manage')"
                trailing-icon="i-lucide-chevron-right"
                variant="link"
                size="xs"
                class="shrink-0 p-0"
                @click="onManageMembers"
              />
            </div>
          </div>

          <RoomsDeleteModal :room-id="room.id" :room-name="room.name" @deleted="exitRoom">
            <UButton
              icon="i-lucide-trash-2"
              :label="$t('rooms.delete_room')"
              color="error"
              variant="soft"
              size="lg"
              block
              :disabled="!canDelete"
              class="min-h-11"
            />
          </RoomsDeleteModal>
        </section>

        <RemoveModal
          :title="$t('rooms.leave_room')"
          :description="
            $t(isOwner ? 'rooms.leave_room_owner_description' : 'rooms.leave_room_description', {
              name: room.name,
            })
          "
          :confirm-label="$t('rooms.leave_room')"
          :on-delete="leaveRoom"
        >
          <UButton
            icon="i-lucide-log-out"
            :label="$t('rooms.leave_room')"
            color="error"
            variant="soft"
            size="lg"
            block
            :disabled="submitting"
            class="min-h-11"
          />
        </RemoveModal>

        <p class="flex items-start gap-2 px-0.5 text-xs leading-relaxed text-muted">
          <UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0" />
          {{ $t("rooms.every_split_uses_integer_amounts_to_keep_shared_balances_accurate_down") }}
        </p>
      </div>
    </template>

    <template v-if="isAdmin || !!membership" #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('common.save')"
        size="lg"
        block
        :loading="submitting"
        :disabled="!dirty"
        class="mx-auto min-h-12 max-w-xl"
      />
    </template>
  </UModal>
</template>
