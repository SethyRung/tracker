<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { Currency } from "#shared/types/money";
import type { ApiResponse } from "#shared/types/response";

const props = defineProps<{
  room: {
    id: string;
    name: string;
    role: string;
    usdEnabled: boolean;
    khrEnabled: boolean;
    memberCount: number;
  };
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: []; manageMembers: [] }>();

const { t } = useI18n();
const { user } = useUserSession();
const { refresh: refreshRooms } = useRoomMemberships();
const lastRoomId = useLastRoomId();
const toast = useToast();
const { copy } = useClipboard();
const formId = useId();

const schema = computed(() =>
  z.object({
    name: z
      .string(t("rooms.give_your_room_a_name"))
      .trim()
      .min(1, t("rooms.give_your_room_a_name"))
      .max(80, t("common.keep_it_under_80_characters")),
    currencies: z
      .array(
        z.enum(["USD", "KHR"], t("common.choose_usd_or_khr")),
        t("rooms.pick_at_least_one_currency"),
      )
      .min(1, t("rooms.pick_at_least_one_currency")),
  }),
);
type Schema = z.output<typeof schema.value>;

const state = reactive<Schema>({ name: "", currencies: [] });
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

const isAdmin = computed(() => props.room.role === "admin");
const emailVerified = computed(() => user.value?.emailVerified === true);
const isSoleMember = computed(() => props.room.memberCount === 1);
const canDelete = computed(() => isAdmin.value && emailVerified.value && isSoleMember.value);
const dirty = computed(
  () =>
    state.name.trim() !== props.room.name ||
    state.currencies.includes("USD") !== props.room.usdEnabled ||
    state.currencies.includes("KHR") !== props.room.khrEnabled,
);

function syncFromRoom(room: { name: string; usdEnabled: boolean; khrEnabled: boolean }) {
  state.name = room.name;
  state.currencies = [
    ...(room.usdEnabled ? (["USD"] as const) : []),
    ...(room.khrEnabled ? (["KHR"] as const) : []),
  ];
}

watch(
  [open, () => props.room],
  ([shown, room]) => {
    if (shown && !submitting.value) syncFromRoom(room);
  },
  { immediate: true, deep: true },
);

function toggleCurrency(code: Currency) {
  if (!isAdmin.value || submitting.value) return;
  if (state.currencies.includes(code)) {
    state.currencies = state.currencies.filter((currency) => currency !== code);
  } else {
    state.currencies = [...state.currencies, code];
  }
}

async function onSubmit(event: FormSubmitEvent<Schema>) {
  if (submitting.value || !isAdmin.value || !dirty.value) return;
  submitting.value = true;
  try {
    const res = await $fetch<ApiResponse<{ name: string }>>(`/api/rooms/${props.room.id}`, {
      method: "PATCH",
      body: {
        name: event.data.name,
        usdEnabled: event.data.currencies.includes("USD"),
        khrEnabled: event.data.currencies.includes("KHR"),
      },
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    await refreshRooms();
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("rooms.room_updated"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("rooms.could_not_update_room"),
      color: "error",
      description: getErrorMessage(error, t("common.please_try_again")),
    });
  } finally {
    submitting.value = false;
  }
}

async function copyRoomId() {
  try {
    await copy(props.room.id);
    toast.add({ title: t("rooms.room_id_copied"), icon: "i-lucide-copy", color: "success" });
  } catch {
    toast.add({ title: t("rooms.could_not_copy_room_id"), color: "error" });
  }
}

function onManageMembers() {
  open.value = false;
  emit("manageMembers");
}

async function onDeleted() {
  if (lastRoomId.value === props.room.id) lastRoomId.value = "";
  open.value = false;
  await refreshRooms();
  await navigateTo("/");
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('rooms.room_settings_2')"
    fullscreen
    :dismissible="!submitting"
    close-icon="i-lucide-chevron-left"
    :close="{ disabled: submitting }"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-5">
        <UAlert
          v-if="!isAdmin"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="$t('rooms.only_admins_can_change_room_settings')"
          :description="$t('rooms.you_can_view_the_room_name_and_enabled_currencies_here')"
        />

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
              <dt class="text-muted">{{ $t("rooms.your_role") }}</dt>
              <dd>
                <UBadge
                  :label="isAdmin ? $t('rooms.admin') : $t('common.member')"
                  :color="isAdmin ? 'primary' : 'neutral'"
                  variant="subtle"
                  size="sm"
                  class="rounded-full"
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

        <section v-if="isAdmin" class="space-y-3 rounded-xl border border-error/30 bg-default p-4">
          <div class="flex items-center gap-2 text-error">
            <UIcon name="i-lucide-triangle-alert" class="size-4.5 shrink-0" />
            <h2 class="text-sm font-bold">{{ $t("rooms.danger_zone") }}</h2>
          </div>

          <p class="text-xs leading-relaxed text-muted">
            {{ $t("rooms.retire_this_household_so_it_no_longer_appears_in_anyone_s_dashboard_or") }}
          </p>

          <div class="space-y-2 rounded-xl bg-elevated px-3 py-2.5 text-xs">
            <div class="flex items-center gap-2">
              <UIcon
                :name="emailVerified ? 'i-lucide-check' : 'i-lucide-lock'"
                class="size-4 shrink-0"
                :class="emailVerified ? 'text-success' : 'text-muted'"
              />
              <span :class="emailVerified ? 'font-medium text-highlighted' : 'text-toned'">
                {{ $t(emailVerified ? "rooms.email_verified" : "rooms.verify_email_first") }}
              </span>
            </div>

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

          <RoomsDeleteModal :room-id="room.id" :room-name="room.name" @deleted="onDeleted">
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

        <p class="flex items-start gap-2 px-0.5 text-xs leading-relaxed text-muted">
          <UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0" />
          {{ $t("rooms.every_split_uses_integer_amounts_to_keep_shared_balances_accurate_down") }}
        </p>
      </div>
    </template>

    <template v-if="isAdmin" #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('rooms.save_changes')"
        size="lg"
        block
        :loading="submitting"
        :disabled="!dirty"
        class="mx-auto min-h-12 max-w-xl"
      />
    </template>
  </UModal>
</template>
