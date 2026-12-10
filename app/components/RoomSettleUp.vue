<script setup lang="ts">
import type { SuggestedTransfer } from "#shared/types/settlement";
import { getClearableBills, splitViewerTransfers } from "#shared/utils/settle-up";

interface SettleUpOverview {
  entries: Array<{
    id: string;
    notes: string | null;
    currency: string;
    amountMinor: number;
    date: string;
    createdAt: string;
    status: string;
    clearedAt: string | null;
    paidByMembershipId: string;
    categoryId: string | null;
  }>;
  categories: Array<{ id: string; name: string }>;
  members: Array<{
    id: string;
    userId: string | null;
    avatarUrl?: string | null;
    color?: string | null;
  }>;
  settlement: {
    usd: { suggestTransfer: Array<SuggestedTransfer> };
    khr: { suggestTransfer: Array<SuggestedTransfer> };
  };
}

const props = defineProps<{
  room: { id: string; name: string; usdEnabled: boolean; khrEnabled: boolean };
  monthLabel: string;
  monthClosed?: boolean;
  viewerMembershipId?: string;
  overview?: SettleUpOverview;
  loading?: boolean;
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{
  refresh: [];
  openSend: [payload: { membershipId: string; amountLabel: string }];
  openReceive: [];
}>();

const { t, locale } = useI18n();
const toast = useToast();

const savingClear = ref(false);
const confirmingClearIds = ref<Array<string>>([]);
const clearedBatch = shallowRef<ClearingResult | null>(null);
const clearResultOpen = ref(false);
const clearingResultTimer = ref<ReturnType<typeof setTimeout> | null>(null);
const clearConfirmationOpen = computed({
  get: () => confirmingClearIds.value.length > 0,
  set: (value) => {
    if (!value) {
      confirmingClearIds.value = [];
    }
  },
});

function cancelPendingClearingResult() {
  if (clearingResultTimer.value === null) {
    return;
  }
  clearTimeout(clearingResultTimer.value);
  clearingResultTimer.value = null;
}

function showClearingResult() {
  cancelPendingClearingResult();
  if (!open.value || !clearedBatch.value) {
    return;
  }
  clearResultOpen.value = true;
}

function openPendingClearingResult() {
  if (clearingResultTimer.value !== null) {
    showClearingResult();
  }
}

watch(open, (isOpen) => {
  if (!isOpen) {
    cancelPendingClearingResult();
    clearResultOpen.value = false;
    clearedBatch.value = null;
  }
});

onScopeDispose(cancelPendingClearingResult);

const memberById = computed(
  () => new Map((props.overview?.members ?? []).map((member) => [member.id, member])),
);
const categoryById = computed(
  () => new Map((props.overview?.categories ?? []).map((category) => [category.id, category.name])),
);

const viewerTransfers = computed(() =>
  splitViewerTransfers(
    {
      usd: props.room.usdEnabled ? props.overview?.settlement.usd.suggestTransfer : [],
      khr: props.room.khrEnabled ? props.overview?.settlement.khr.suggestTransfer : [],
    },
    props.viewerMembershipId,
  ),
);

const clearableBills = computed(() =>
  getClearableBills(props.overview?.entries ?? [], props.viewerMembershipId),
);

const isAllSettled = computed(
  () =>
    !viewerTransfers.value.youOwe.length &&
    !viewerTransfers.value.owedToYou.length &&
    !clearableBills.value.length,
);

function canOpenKhqr(membershipId: string) {
  return Boolean(memberById.value.get(membershipId)?.userId);
}

function sendTransfer(item: { currency: Currency; transfer: SuggestedTransfer }) {
  emit("openSend", {
    membershipId: item.transfer.toMembershipId,
    amountLabel: formatSuggestedTransfer(item.transfer, item.currency),
  });
}

function entryCategoryName(categoryId: string | null) {
  return (categoryId && categoryById.value.get(categoryId)) || t("common.uncategorized");
}

function entryDateLabel(date: string) {
  return toDayJS(date).tz(PHNOM_PENH_TZ).locale(locale.value).format("MMM D");
}

function entryAmountLabel(entry: { currency: string; amountMinor: number }) {
  return isValidCurrency(entry.currency)
    ? formatMoney({ amount_minor: entry.amountMinor, currency: entry.currency })
    : String(entry.amountMinor);
}

async function clearBills(entryIds: Array<string>, close: () => void) {
  if (savingClear.value || !entryIds.length || props.monthClosed) {
    return;
  }
  savingClear.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.room.id}/entries/clearing`, {
      method: "PATCH",
      body: { action: "clear", entryIds },
    });
    if (!isSuccessResponse<boolean | ClearingResult>(res)) {
      throw new Error(res.status.message);
    }
    const batch = typeof res.data !== "boolean" ? res.data : null;
    if (batch?.bills.length) {
      clearedBatch.value = batch;
      clearingResultTimer.value = setTimeout(openPendingClearingResult, 700);
    }
    close();
    confirmingClearIds.value = [];
    emit("refresh");
    if (!batch?.bills.length) {
      toast.add({
        icon: "i-lucide-circle-check",
        title: t("settle_up.cleared_toast", entryIds.length),
        color: "success",
      });
    }
  } catch (error) {
    toast.add({
      title: t("common.could_not_save"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  } finally {
    savingClear.value = false;
  }
}
</script>

<template>
  <ClientOnly>
    <UDrawer
      v-model:open="open"
      :title="$t('dashboard.settle_up')"
      :description="`${room.name} · ${monthLabel} · ${$t('settle_up.subtitle')}`"
      fixed
      :ui="{
        content: 'rounded-t-2xl max-h-[92dvh]',
        container: 'mx-auto max-w-xl overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]',
        title: 'text-2xl leading-snug font-bold [&:lang(en)]:tracking-tight',
        description: 'mt-1 text-sm leading-relaxed text-pretty',
      }"
    >
      <template #body>
        <div class="space-y-6">
          <UButton
            v-if="clearedBatch"
            :label="$t('settlement.view_suggested_transfers')"
            icon="i-lucide-arrow-right-left"
            color="neutral"
            variant="outline"
            block
            class="min-h-11"
            @click="showClearingResult"
          />

          <div v-if="loading && !overview" class="space-y-3 py-2">
            <USkeleton v-for="index in 3" :key="index" class="h-16 w-full rounded-xl" />
          </div>

          <div
            v-else-if="isAllSettled"
            class="flex flex-col items-center gap-3 rounded-2xl border border-default bg-muted/50 px-5 py-8 text-center"
          >
            <div class="grid size-12 place-items-center rounded-xl bg-success/10 text-success">
              <UIcon name="i-lucide-circle-check-big" class="size-6" />
            </div>
            <p class="text-sm font-semibold text-highlighted">
              {{ $t("common.everyone_is_even_no_transfers_needed") }}
            </p>
          </div>

          <template v-else>
            <section v-if="viewerTransfers.youOwe.length" class="space-y-2">
              <h2 class="text-sm font-semibold text-toned">
                {{ $t("settle_up.you_owe") }}
              </h2>

              <ul
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="item in viewerTransfers.youOwe"
                  :key="`${item.currency}-${item.transfer.fromMembershipId}-${item.transfer.toMembershipId}`"
                  class="flex items-center justify-between gap-3 px-3.5 py-3"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UAvatar
                      :src="memberById.get(item.transfer.toMembershipId)?.avatarUrl || undefined"
                      :text="payerInitials(item.transfer.toName)"
                      size="sm"
                      class="shrink-0 rounded-lg"
                      :style="
                        memberAvatarStyle(memberById.get(item.transfer.toMembershipId)?.color)
                      "
                      :ui="{ fallback: 'font-semibold text-highlighted' }"
                    />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-highlighted">
                        {{ item.transfer.toName }}
                      </p>
                      <p class="text-xs font-medium text-muted tabular-nums">
                        {{ formatSuggestedTransfer(item.transfer, item.currency) }}
                      </p>
                    </div>
                  </div>

                  <UButton
                    v-if="canOpenKhqr(item.transfer.toMembershipId)"
                    size="sm"
                    color="primary"
                    variant="soft"
                    icon="i-lucide-qr-code"
                    :label="$t('dashboard.send')"
                    class="min-h-11 shrink-0"
                    @click="sendTransfer(item)"
                  />
                </li>
              </ul>
            </section>

            <section v-if="viewerTransfers.owedToYou.length" class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-toned">
                  {{ $t("settle_up.owed_to_you") }}
                </h2>

                <UButton
                  size="xs"
                  color="neutral"
                  variant="soft"
                  icon="i-lucide-qr-code"
                  :label="$t('dashboard.receive')"
                  class="min-h-9 shrink-0"
                  @click="emit('openReceive')"
                />
              </div>

              <ul
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="item in viewerTransfers.owedToYou"
                  :key="`${item.currency}-${item.transfer.fromMembershipId}-${item.transfer.toMembershipId}`"
                  class="flex items-center justify-between gap-3 px-3.5 py-3"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UAvatar
                      :src="memberById.get(item.transfer.fromMembershipId)?.avatarUrl || undefined"
                      :text="payerInitials(item.transfer.fromName)"
                      size="sm"
                      class="shrink-0 rounded-lg"
                      :style="
                        memberAvatarStyle(memberById.get(item.transfer.fromMembershipId)?.color)
                      "
                      :ui="{ fallback: 'font-semibold text-highlighted' }"
                    />
                    <p class="truncate text-sm font-semibold text-highlighted">
                      {{ item.transfer.fromName }}
                    </p>
                  </div>

                  <span class="shrink-0 text-sm font-bold text-success tabular-nums">
                    +{{ formatSuggestedTransfer(item.transfer, item.currency) }}
                  </span>
                </li>
              </ul>
            </section>

            <section v-if="clearableBills.length" class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-toned">
                  {{ $t("settle_up.bills_to_clear") }}
                </h2>

                <UButton
                  v-if="!monthClosed && clearableBills.length > 1"
                  size="xs"
                  color="primary"
                  variant="soft"
                  icon="i-lucide-check-check"
                  :label="$t('settle_up.clear_all', { count: clearableBills.length })"
                  :disabled="savingClear"
                  class="min-h-9 shrink-0"
                  @click="confirmingClearIds = clearableBills.map((entry) => entry.id)"
                />
              </div>

              <p v-if="monthClosed" class="text-xs text-muted">
                {{ $t("common.month_closed") }}
              </p>

              <ul
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="entry in clearableBills"
                  :key="entry.id"
                  class="flex items-center justify-between gap-3 px-3.5 py-3"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <div
                      class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
                    >
                      <UIcon
                        :name="categoryIcon(entryCategoryName(entry.categoryId))"
                        class="size-5"
                      />
                    </div>

                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-highlighted">
                        {{ entryTitle(entry.notes, entryCategoryName(entry.categoryId)) }}
                      </p>
                      <p class="truncate text-xs text-muted tabular-nums">
                        {{ entryDateLabel(entry.date) }} · {{ entryAmountLabel(entry) }}
                      </p>
                    </div>
                  </div>

                  <UButton
                    size="sm"
                    color="neutral"
                    variant="outline"
                    icon="i-lucide-check"
                    :label="$t('settle_up.clear_one')"
                    :disabled="monthClosed || savingClear"
                    class="min-h-11 shrink-0"
                    @click="confirmingClearIds = [entry.id]"
                  />
                </li>
              </ul>
            </section>
          </template>
        </div>

        <RemoveModal
          v-model:open="clearConfirmationOpen"
          :title="$t('entries.clear_bill_count', confirmingClearIds.length)"
          :description="$t('entries.clear_bill_description')"
          :confirm-label="$t('entries.clear_bill_count', confirmingClearIds.length)"
          :on-delete="(close) => clearBills(confirmingClearIds, close)"
          @after:leave="openPendingClearingResult"
        />

        <ClearingResultDrawer
          v-model:open="clearResultOpen"
          :result="clearedBatch"
          :room-name="room.name"
          :members="memberById"
          :can-clear-more="false"
        />
      </template>
    </UDrawer>
  </ClientOnly>
</template>
