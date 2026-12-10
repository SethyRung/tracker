<script setup lang="ts">
import { CalendarDate, today } from "@internationalized/date";
import type { LedgerFilterState, LedgerStatusFilter } from "#shared/utils/ledger-filter";
import { matchesLedgerFilters } from "#shared/utils/ledger-filter";

const props = defineProps<{
  room: { id: string; name: string; role: RoomRole; usdEnabled: boolean; khrEnabled: boolean };
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: []; editTemplate: [categoryId: string | null] }>();

const { t, locale } = useI18n();
const { user } = useUserSession();
const toast = useToast();

const currentMonth = monthKey();
const selectedMonth = ref(currentMonth);
const maxMonth = today(PHNOM_PENH_TZ);
const filters = reactive<LedgerFilterState>({
  currency: "all",
  categoryId: "all",
  paidByMembershipId: "all",
  status: "all",
  search: "",
});

function toMonthDate(key: string) {
  const [year, monthNumber] = key.split("-");
  return new CalendarDate(Number(year), Number(monthNumber), 1);
}

const monthDate = computed({
  get: () => toMonthDate(selectedMonth.value),
  set(value) {
    if (!value || !("year" in value) || !("month" in value)) {
      return;
    }
    const key = `${value.year}-${String(value.month).padStart(2, "0")}`;
    if (!isValidMonthKey(key) || key > monthKey() || key === selectedMonth.value) {
      return;
    }
    selectedMonth.value = key;
  },
});

const monthLabel = computed(() =>
  toDayJS(selectedMonth.value, "YYYY-MM").locale(locale.value).format("MMM YYYY"),
);
const initialDate = computed(() =>
  selectedMonth.value === monthKey()
    ? now().startOf("day").toISOString()
    : monthRange(selectedMonth.value).start.toISOString(),
);

const { data, status, refresh } = useLazyFetch(() => `/api/rooms/${props.room.id}/overview`, {
  query: () => ({ month: selectedMonth.value }),
  server: false,
  immediate: false,
});

const overview = computed(() => (isSuccessResponse(data.value) ? data.value.data : undefined));
const isAdmin = computed(() => canAdministerRoom(props.room.role));

type OverviewData = NonNullable<typeof overview.value>;
type RawEntry = OverviewData["entries"][number];
type RawMember = OverviewData["members"][number];
const transferMembers = computed(
  () => new Map(overview.value?.members.map((member) => [member.id, member])),
);

function buildBreakdown(
  entry: RawEntry,
  memberById: Map<string, RawMember>,
  joinedAtByMember: Map<string, number>,
) {
  const shares = splitAmount(entry, (id) => joinedAtByMember.get(id) ?? Number.NaN);
  const equalShare = entry.splitEqually
    ? formatEqualShare(entry.amountMinor, entry.weights.length, entry.currency)
    : null;

  return entry.weights.map((weight) => {
    const member = memberById.get(weight.membershipId);
    const name = member
      ? member.nickname || member.userName || t("common.member")
      : t("common.former_roommate");
    const shareMinor = shares.get(weight.membershipId) ?? 0;
    return {
      membershipId: weight.membershipId,
      name,
      isYou: typeof member?.userId === "string" && member.userId === user.value?.id,
      formattedShare:
        equalShare ?? formatMoney({ amount_minor: shareMinor, currency: entry.currency }),
    };
  });
}

const ledger = computed(() => {
  const result = overview.value;
  if (!result) {
    return;
  }

  const memberById = new Map(result.members.map((member) => [member.id, member]));
  const settlementMembers = [...result.members, ...result.formerAttendees].map((member) => ({
    id: member.id,
    joinedAt: new Date(member.joinedAt),
    leftAt: member.leftAt ? new Date(member.leftAt) : null,
  }));
  const joinedAtByMember = new Map(
    settlementMembers.map(({ id, joinedAt }) => [id, joinedAt.getTime()]),
  );
  const categoryById = new Map(result.categories.map((category) => [category.id, category]));
  const currentMembershipId = result.members.find((member) => member.userId === user.value?.id)?.id;

  const entries = result.entries
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((entry) => {
      const category = entry.categoryId ? categoryById.get(entry.categoryId) : undefined;
      const categoryName = category?.name || t("common.uncategorized");
      const payer = memberById.get(entry.paidByMembershipId);
      const payerName = payer
        ? payer.nickname || payer.userName || t("common.member")
        : t("common.former_roommate");
      const first = entry.weights[0];
      const customSplit =
        !!first &&
        !entry.splitEqually &&
        entry.weights.some(
          (weight) =>
            Math.abs(
              (weight.shareMinor ?? weight.weightBps) - (first.shareMinor ?? first.weightBps),
            ) > 1,
        );
      const recurring = !!entry.templateId || category?.recurringType === "recurring";
      const breakdown = buildBreakdown(entry, memberById, joinedAtByMember);

      const splitSummary =
        entry.weights.length === 1
          ? t("entries.one_person")
          : entry.weights.length
            ? t(customSplit ? "entries.custom_split_people" : "entries.equal_split_people", {
                count: entry.weights.length,
              })
            : t("entries.no_split");

      const userBalance = currentMembershipId
        ? settle([entry], settlementMembers).balances.find(
            (balance) => balance.membershipId === currentMembershipId,
          )
        : undefined;

      let impact: { text: string; positive: boolean } | null = null;
      if (userBalance && userBalance.net > 0) {
        impact = {
          text: `+${formatMoney({ amount_minor: roundDisplayMinor(userBalance.net, entry.currency), currency: entry.currency })}`,
          positive: true,
        };
      } else if (userBalance && userBalance.net < 0) {
        impact = {
          text: `${t("common.your_share")} ${formatMoney({ amount_minor: roundDisplayMinor(-userBalance.net, entry.currency), currency: entry.currency })}`,
          positive: false,
        };
      }

      const zonedDate = toDayJS(entry.date).tz(PHNOM_PENH_TZ).locale(locale.value);
      return {
        ...entry,
        title: entryTitle(entry.notes, categoryName),
        categoryName,
        icon: categoryIcon(categoryName),
        payerName,
        isFormerPayer: !payer,
        customSplit,
        recurring,
        splitSummary,
        breakdown,
        searchAttendees: breakdown.map((item) => item.name).join(" "),
        formattedAmount: formatMoney({ amount_minor: entry.amountMinor, currency: entry.currency }),
        rawAmountText:
          entry.currency === "USD"
            ? (entry.amountMinor / 100).toFixed(2)
            : String(entry.amountMinor),
        shortDate: zonedDate.format("MMM D"),
        dateFormatted: zonedDate.format("MMM D, YYYY"),
        impact,
        badge: entry.clearUndoRequestedAt
          ? ({ label: t("entries.status_undo_requested"), color: "warning" } as const)
          : entry.clearedAt
            ? ({ label: t("entries.status_cleared"), color: "success" } as const)
            : entry.status === "draft"
              ? ({ label: t("common.draft"), color: "warning" } as const)
              : recurring
                ? ({ label: t("common.recurring"), color: "success" } as const)
                : undefined,
      };
    });

  const enabled = CURRENCIES.filter(
    (currency) =>
      (currency === "USD" && props.room.usdEnabled) ||
      (currency === "KHR" && props.room.khrEnabled) ||
      entries.some((entry) => entry.currency === currency),
  );
  const currencies: Array<Currency> = enabled.length ? enabled : [...CURRENCIES];

  const categoryItems = [
    { id: "all", label: t("common.all") },
    ...result.categories.map((category) => ({
      id: category.id,
      label: category.name,
    })),
  ];
  if (entries.some((entry) => !entry.categoryId)) {
    categoryItems.push({ id: "uncategorized", label: t("common.uncategorized") });
  }

  const payerItems = [
    { label: t("entries.all_payers"), value: "all" },
    ...result.members.map((member) => {
      const displayName = member.nickname || member.userName || t("common.member");
      const isYou = typeof member.userId === "string" && member.userId === user.value?.id;
      return {
        label: isYou ? `${displayName} ${t("common.you_2")}` : displayName,
        value: member.id,
      };
    }),
  ];
  if (entries.some((entry) => entry.isFormerPayer)) {
    payerItems.push({ label: t("common.former_roommate"), value: "former" });
  }

  const statusItems: Array<{ label: string; value: LedgerStatusFilter }> = [
    { label: t("entries.all_statuses"), value: "all" },
    { label: t("entries.status_uncleared"), value: "uncleared" },
    { label: t("entries.status_cleared"), value: "cleared" },
  ];
  if (entries.some((entry) => Boolean(entry.clearUndoRequestedAt))) {
    statusItems.push({ label: t("entries.status_undo_requested"), value: "undo_requested" });
  }

  return {
    members: result.members,
    formerAttendees: result.formerAttendees,
    categories: result.categories,
    currentMembershipId,
    entries,
    currencies,
    currencyItems: [
      { label: t("common.all"), value: "all" },
      ...currencies.map((currency) => ({ label: currency, value: currency })),
    ],
    categoryItems,
    payerItems,
    statusItems,
    monthClosed: result.snapshot.status === "closed",
  };
});

type LedgerEntry = NonNullable<typeof ledger.value>["entries"][number];

const activeSearch = computed(() => filters.search.trim().toLocaleLowerCase(locale.value));

const visible = computed(() => {
  const entries = (ledger.value?.entries ?? []).filter((entry) =>
    matchesLedgerFilters(entry, filters, locale.value),
  );
  return {
    entries,
    totals: summarizeOverviewEntries(entries),
  };
});

const hasActiveFilter = computed(
  () =>
    filters.currency !== "all" ||
    filters.categoryId !== "all" ||
    filters.paidByMembershipId !== "all" ||
    filters.status !== "all" ||
    !!activeSearch.value,
);
const loadFailed = computed(
  () => status.value === "error" || (status.value === "success" && !ledger.value),
);

const editing = shallowRef<LedgerEntry | null>(null);
const formOpen = ref(false);
const detailOpen = ref(false);
useOverlayBack(detailOpen);
useOverlayBack(formOpen);
const detailEntryId = ref<string | null>(null);
const detailEntry = computed(() =>
  ledger.value?.entries.find((entry) => entry.id === detailEntryId.value),
);
const entryToRemove = shallowRef<LedgerEntry | null>(null);
const publishingId = ref<string | null>(null);
const ledgerMode = ref<"all" | "select" | "review">("all");
const selectedBillIds = ref<Array<string>>([]);
const confirmingClearIds = ref<Array<string>>([]);
const clearedBatch = shallowRef<ClearingResult | null>(null);
const clearResultOpen = ref(false);
let clearingResultTimer: ReturnType<typeof setTimeout> | null = null;
const savingClear = ref(false);

const selectingBills = computed({
  get: () => ledgerMode.value === "select",
  set: (active: boolean | null) => {
    if (active) {
      ledgerMode.value = "select";
    } else {
      resetClearing();
    }
  },
});

const clearConfirmationOpen = computed({
  get: () => confirmingClearIds.value.length > 0,
  set: (open: boolean) => {
    if (!open) {
      confirmingClearIds.value = [];
    }
  },
});

const removeOpen = computed({
  get: () => entryToRemove.value !== null,
  set: (value: boolean) => {
    if (!value) {
      entryToRemove.value = null;
    }
  },
});

const blockedCategoryIds = computed(() =>
  (ledger.value?.entries ?? []).flatMap((entry) =>
    entry.categoryId && entry.id !== editing.value?.id ? [entry.categoryId] : [],
  ),
);

function canEdit(entry: LedgerEntry) {
  return (
    !!ledger.value &&
    !ledger.value.monthClosed &&
    !entry.clearedAt &&
    (isAdmin.value || (entry.status === "published" && entry.createdByUserId === user.value?.id))
  );
}

function canClear(entry: LedgerEntry) {
  return (
    !ledger.value?.monthClosed &&
    entry.status === "published" &&
    !entry.clearedAt &&
    entry.paidByMembershipId === ledger.value?.currentMembershipId
  );
}

const canSelectBills = computed(() => ledger.value?.entries.some(canClear));
const pendingUndoBills = computed(() =>
  isAdmin.value ? (ledger.value?.entries ?? []).filter((entry) => entry.clearUndoRequestedAt) : [],
);
const listedEntries = computed(() => {
  if (ledgerMode.value === "review") {
    return pendingUndoBills.value;
  }
  return ledgerMode.value === "select"
    ? visible.value.entries.filter(canClear)
    : visible.value.entries;
});
const detailCanRequestUndo = computed(
  () =>
    !!detailEntry.value?.clearedAt &&
    !detailEntry.value.clearUndoRequestedAt &&
    !ledger.value?.monthClosed &&
    detailEntry.value.paidByMembershipId === ledger.value?.currentMembershipId,
);

const detailCanPublish = computed(
  () =>
    !!detailEntry.value &&
    isAdmin.value &&
    detailEntry.value.status === "draft" &&
    !ledger.value?.monthClosed,
);
const detailCanClear = computed(() => !!detailEntry.value && canClear(detailEntry.value));
const detailCanEdit = computed(() => !!detailEntry.value && canEdit(detailEntry.value));
const detailCanEditTemplate = computed(
  () => !!detailEntry.value && isAdmin.value && detailEntry.value.recurring,
);
const detailHasActions = computed(
  () =>
    detailCanClear.value ||
    detailCanPublish.value ||
    detailCanEdit.value ||
    detailCanEditTemplate.value,
);
let pendingDetailAction: (() => void) | null = null;
let detailActionTimer: ReturnType<typeof setTimeout> | null = null;

function flushDetailAction() {
  if (detailActionTimer) {
    clearTimeout(detailActionTimer);
    detailActionTimer = null;
  }
  const run = pendingDetailAction;
  pendingDetailAction = null;
  if (!run && !detailOpen.value) {
    detailEntryId.value = null;
  }
  run?.();
}

function runAfterDetailCloses(action: () => void) {
  pendingDetailAction = action;
  detailOpen.value = false;
  detailActionTimer = setTimeout(flushDetailAction, 700);
}

function openDetail(entry: LedgerEntry) {
  if (ledgerMode.value === "select") {
    const selected = selectedBillIds.value;
    selectedBillIds.value = selected.includes(entry.id)
      ? selected.filter((id) => id !== entry.id)
      : [...selected, entry.id];
    return;
  }
  detailEntryId.value = entry.id;
  detailOpen.value = true;
}

function confirmSingleClear(entry: LedgerEntry) {
  runAfterDetailCloses(() => {
    confirmingClearIds.value = [entry.id];
  });
}

function addBill() {
  if (status.value === "success" && ledger.value?.monthClosed) {
    return;
  }
  editing.value = null;
  formOpen.value = true;
}

function editFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !canEdit(entry)) {
    return;
  }
  runAfterDetailCloses(() => {
    editing.value = entry;
    formOpen.value = true;
  });
}

function editTemplateFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !isAdmin.value || !entry.recurring) {
    return;
  }
  runAfterDetailCloses(() => {
    emit("editTemplate", entry.categoryId);
  });
}

function removeFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !canEdit(entry)) {
    return;
  }
  runAfterDetailCloses(() => {
    entryToRemove.value = entry;
  });
}

async function onPublish(entry: LedgerEntry) {
  if (publishingId.value || !canEdit(entry) || !isAdmin.value || entry.status !== "draft") {
    return;
  }
  publishingId.value = entry.id;
  try {
    const res = await $fetch(`/api/rooms/${props.room.id}/entries/${entry.id}/publish`, {
      method: "POST",
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    detailOpen.value = false;
    await onMutated();
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("entries.bill_published"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      title: t("entries.could_not_publish_bill"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  } finally {
    publishingId.value = null;
  }
}

async function onRemoveEntry(close: () => void) {
  const entry = entryToRemove.value;
  if (!entry || !canEdit(entry)) {
    return;
  }
  try {
    const res = await $fetch<ApiResponse<boolean>>(
      `/api/rooms/${props.room.id}/entries/${entry.id}`,
      {
        method: "DELETE",
      },
    );
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    close();
    await onMutated();
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("entries.bill_deleted"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      title: t("entries.could_not_delete_bill"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  }
}

async function onMutated() {
  emit("refresh");
  await refresh();
}

type ClearingAction =
  | { action: "clear"; entryIds: Array<string> }
  | { action: "request_undo"; entryId: string }
  | { action: "approve_undo" | "decline_undo"; entryId: string; requestedAt: string };

async function saveClearing(body: ClearingAction) {
  if (savingClear.value) {
    return;
  }
  savingClear.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.room.id}/entries/clearing`, {
      method: "PATCH",
      body,
    });
    if (!isSuccessResponse<boolean | ClearingResult>(res)) {
      throw new Error(res.status.message);
    }
    const batch =
      typeof res.data !== "boolean" &&
      body.action === "clear" &&
      confirmingClearIds.value === body.entryIds
        ? res.data
        : null;
    if (batch) {
      resetClearing();
      if (batch.bills.length) {
        clearedBatch.value = batch;
        clearingResultTimer = setTimeout(openPendingClearingResult, 700);
      }
    }
    await onMutated();
    if (!batch?.bills.length) {
      toast.add({ title: t("common.saved"), color: "success" });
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

function reviewUndo(entry: LedgerEntry, action: "approve_undo" | "decline_undo") {
  if (!entry.clearUndoRequestedAt) {
    return;
  }
  return saveClearing({ action, entryId: entry.id, requestedAt: entry.clearUndoRequestedAt });
}

function resetClearing() {
  ledgerMode.value = "all";
  selectedBillIds.value = [];
  confirmingClearIds.value = [];
}

function cancelPendingClearingResult() {
  if (clearingResultTimer === null) {
    return;
  }
  clearTimeout(clearingResultTimer);
  clearingResultTimer = null;
}

function openPendingClearingResult() {
  if (clearingResultTimer !== null) {
    showClearingResult();
  }
}

function showClearingResult() {
  cancelPendingClearingResult();
  if (!open.value || !clearedBatch.value) {
    return;
  }
  clearResultOpen.value = true;
}

function clearMoreBills() {
  clearFilters();
  selectingBills.value = true;
}

function clearFilters() {
  Object.assign(filters, {
    currency: "all",
    categoryId: "all",
    paidByMembershipId: "all",
    status: "all",
    search: "",
  });
}

function exportCsv() {
  if (status.value !== "success" || !visible.value.entries.length) {
    return;
  }
  const csv = overviewCsv(
    visible.value.entries.map((entry) => ({
      ...entry,
      description: entry.title,
      category: entry.categoryName,
      paidBy: entry.payerName,
    })),
  );
  downloadBlob(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }),
    `tracker-ledger-${props.room.id}-${selectedMonth.value}.csv`,
  );
}

watch([open, selectedMonth, () => props.room.id], () => {
  cancelPendingClearingResult();
  clearResultOpen.value = false;
  clearedBatch.value = null;
});

watch(
  open,
  (shown) => {
    if (shown) {
      void refresh();
      return;
    }
    clearFilters();
    resetClearing();
    formOpen.value = false;
    detailOpen.value = false;
    detailEntryId.value = null;
    entryToRemove.value = null;
    editing.value = null;
  },
  { immediate: true },
);

watch(selectedMonth, () => {
  clearFilters();
  resetClearing();
  formOpen.value = false;
  detailOpen.value = false;
  detailEntryId.value = null;
  entryToRemove.value = null;
  if (open.value) {
    void refresh();
  }
});

watch(
  () => props.room.id,
  () => {
    selectedMonth.value = monthKey();
    clearFilters();
    resetClearing();
    formOpen.value = false;
    detailOpen.value = false;
    detailEntryId.value = null;
    entryToRemove.value = null;
    if (open.value) {
      void refresh();
    }
  },
);

watch(
  () => ledger.value?.currencies,
  (currencies) => {
    if (
      currencies &&
      filters.currency !== "all" &&
      !currencies.includes(filters.currency as Currency)
    ) {
      filters.currency = "all";
    }
  },
);

watch(formOpen, (isOpen) => {
  if (!isOpen) {
    editing.value = null;
  }
});

onBeforeUnmount(() => {
  pendingDetailAction = null;
  if (detailActionTimer) {
    clearTimeout(detailActionTimer);
  }
  cancelPendingClearingResult();
});
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="$t('common.ledger')"
    close-icon="i-lucide-chevron-left"
    :ui="fullscreenSlideoverUi"
  >
    <template #actions>
      <UButton
        icon="i-lucide-download"
        color="neutral"
        variant="ghost"
        class="absolute inset-e-2 top-1/2 size-11 -translate-y-1/2 justify-center"
        :disabled="status !== 'success' || !visible.entries.length"
        @click="exportCsv"
      />
    </template>

    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-3.5">
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 truncate text-base font-semibold text-highlighted">{{ room.name }}</p>

          <UPopover>
            <UButton
              icon="i-lucide-calendar"
              trailing-icon="i-lucide-chevron-down"
              :label="monthLabel"
              color="neutral"
              variant="outline"
              :disabled="status === 'pending'"
              class="min-h-9 shrink-0 rounded-lg"
            />
            <template #content="{ close }">
              <UCalendar
                v-model="monthDate"
                type="month"
                prevent-deselect
                :max-value="maxMonth"
                class="p-2"
                @update:model-value="close"
              />
            </template>
          </UPopover>
        </div>

        <UButton
          v-if="ledgerMode === 'all' && clearedBatch"
          :label="$t('settlement.view_suggested_transfers')"
          icon="i-lucide-arrow-right-left"
          color="neutral"
          variant="outline"
          class="min-h-11"
          @click="showClearingResult"
        />

        <UAlert
          v-if="ledger?.monthClosed"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="$t('entries.this_month_is_read_only')"
          :description="
            $t(isAdmin ? 'entries.reopen_month_admin_hint' : 'entries.reopen_month_member_hint')
          "
        />

        <div
          v-if="ledger"
          class="grid divide-x divide-default rounded-xl border border-default bg-default"
          :class="ledger.currencies.length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <div
            v-for="currency in ledger.currencies"
            :key="currency"
            class="min-w-0 space-y-0.5 px-3.5 py-3"
          >
            <p class="text-xs text-muted">{{ $t("entries.currency_total", { currency }) }}</p>
            <p class="text-lg font-bold text-highlighted tabular-nums sm:text-xl">
              {{ formatMoney({ amount_minor: visible.totals[currency].amountMinor, currency }) }}
            </p>
            <p class="text-xs text-muted">
              {{ $t("categories.bill_count", visible.totals[currency].count) }}
            </p>
          </div>
        </div>

        <UInput
          v-if="ledgerMode !== 'review'"
          v-model="filters.search"
          type="search"
          icon="i-lucide-search"
          color="neutral"
          size="lg"
          class="w-full"
          :placeholder="$t('entries.search_ledger_placeholder')"
          :ui="{ base: 'min-h-11' }"
        >
          <template v-if="filters.search" #trailing>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="xs"
              @click="filters.search = ''"
            />
          </template>
        </UInput>

        <UTabs
          v-if="ledger && ledger.currencies.length > 1 && ledgerMode !== 'review'"
          v-model="filters.currency"
          :items="ledger.currencyItems"
          :content="false"
          color="primary"
          variant="pill"
          :ui="{
            list: 'min-h-10 bg-default ring-1 ring-inset ring-accented',
            indicator: 'bg-primary/10 shadow-none',
            trigger: 'flex-1 data-[state=active]:text-primary',
            label: 'font-semibold',
          }"
        />

        <div v-if="ledger && ledgerMode !== 'review'" class="grid grid-cols-2 gap-2">
          <USelect
            v-model="filters.paidByMembershipId"
            :items="ledger.payerItems"
            value-key="value"
            icon="i-lucide-user"
            color="neutral"
            variant="outline"
            size="md"
            class="w-full"
            :ui="{ base: 'min-h-10' }"
          />
          <USelect
            v-model="filters.status"
            :items="ledger.statusItems"
            value-key="value"
            icon="i-lucide-list-filter"
            color="neutral"
            variant="outline"
            size="md"
            class="w-full"
            :ui="{ base: 'min-h-10' }"
          />
        </div>

        <div
          v-if="ledger && ledgerMode !== 'review'"
          class="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5"
        >
          <UButton
            v-for="item in ledger.categoryItems"
            :key="item.id"
            :label="item.label"
            :color="filters.categoryId === item.id ? 'primary' : 'neutral'"
            :variant="filters.categoryId === item.id ? 'soft' : 'outline'"
            size="sm"
            class="min-h-9 shrink-0 rounded-full px-3"
            @click="filters.categoryId = item.id"
          />
        </div>

        <div
          v-if="ledger && hasActiveFilter && ledgerMode !== 'review'"
          class="flex items-center justify-between gap-2 px-0.5 text-xs text-muted"
        >
          <span>
            {{
              $t("entries.showing_filtered_count", {
                shown: visible.entries.length,
                total: ledger.entries.length,
              })
            }}
          </span>
          <UButton
            :label="$t('common.clear_filters')"
            size="xs"
            color="neutral"
            variant="ghost"
            @click="clearFilters"
          />
        </div>

        <div v-if="ledger && !ledger.monthClosed" class="flex flex-wrap items-center gap-2">
          <UToggle
            v-if="ledgerMode !== 'review' && (canSelectBills || selectingBills)"
            v-model="selectingBills"
            :label="$t('entries.select_bills_to_clear')"
            icon="i-lucide-list-checks"
            color="neutral"
            variant="outline"
            class="min-h-11"
          />
          <UButton
            v-if="ledgerMode === 'all' && pendingUndoBills.length"
            :label="$t('entries.clear_undo_requests', pendingUndoBills.length)"
            color="neutral"
            variant="outline"
            class="min-h-11"
            @click="ledgerMode = 'review'"
          />
          <UButton
            v-if="ledgerMode === 'review'"
            :label="$t('common.back')"
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="ghost"
            class="min-h-11"
            @click="resetClearing"
          />
        </div>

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

        <ul v-else-if="!ledger" class="divide-y divide-default rounded-xl border border-default">
          <li v-for="index in 4" :key="index" class="flex min-h-18 items-center gap-3 px-3 py-2.5">
            <USkeleton class="size-10 shrink-0 rounded-lg motion-reduce:animate-none" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-4 w-32 motion-reduce:animate-none" />
              <USkeleton class="h-3 w-40 motion-reduce:animate-none" />
            </div>
            <div class="space-y-2">
              <USkeleton class="ms-auto h-4 w-16 motion-reduce:animate-none" />
              <USkeleton class="ms-auto h-3 w-20 motion-reduce:animate-none" />
            </div>
          </li>
        </ul>

        <ul
          v-else-if="listedEntries.length"
          class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
        >
          <li v-for="entry in listedEntries" :key="entry.id">
            <button
              type="button"
              class="flex min-h-18 w-full items-center gap-2.5 px-3 py-2.5 text-start hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-elevated sm:gap-3"
              :aria-pressed="
                ledgerMode === 'select' ? selectedBillIds.includes(entry.id) : undefined
              "
              @click="openDetail(entry)"
            >
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
              >
                <UIcon :name="entry.icon" class="size-5" />
              </span>

              <span class="min-w-0 flex-1 space-y-0.5">
                <span class="block truncate text-sm font-semibold text-highlighted">
                  {{ entry.title }}
                </span>
                <span class="block truncate text-xs text-muted">
                  {{ entry.shortDate }} · {{ $t("common.paid_by") }} {{ entry.payerName }}
                </span>
                <span class="flex flex-wrap items-center gap-1.5 text-xs">
                  <span :class="entry.customSplit ? 'font-medium text-warning' : 'text-muted'">
                    {{ entry.splitSummary }}
                  </span>
                  <UBadge
                    v-if="entry.badge"
                    :label="entry.badge.label"
                    :color="entry.badge.color"
                    variant="subtle"
                    size="xs"
                    class="rounded-full"
                  />
                </span>
              </span>

              <span class="max-w-2/5 min-w-0 text-end tabular-nums">
                <span class="block text-sm font-semibold wrap-anywhere text-highlighted">
                  {{ entry.formattedAmount }}
                </span>
                <span
                  v-if="entry.impact"
                  class="block text-xs wrap-anywhere"
                  :class="entry.impact.positive ? 'font-medium text-success' : 'text-muted'"
                >
                  {{ entry.impact.text }}
                </span>
              </span>

              <UIcon
                v-if="ledgerMode === 'select'"
                :name="
                  selectedBillIds.includes(entry.id)
                    ? 'i-lucide-square-check-big'
                    : 'i-lucide-square'
                "
                class="size-5 shrink-0"
                :class="selectedBillIds.includes(entry.id) ? 'text-primary' : 'text-muted'"
              />
              <UIcon v-else name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
            </button>
          </li>
        </ul>

        <div v-else class="space-y-3 rounded-xl border border-default px-4 py-10 text-center">
          <div class="mx-auto grid size-10 place-items-center rounded-lg bg-elevated text-muted">
            <UIcon name="i-lucide-receipt-text" class="size-5" />
          </div>
          <div class="space-y-1">
            <p class="text-sm font-semibold text-highlighted">
              {{
                $t(
                  hasActiveFilter || ledgerMode !== "all"
                    ? "common.no_results"
                    : "common.no_bills_this_month",
                )
              }}
            </p>
            <p v-if="ledgerMode !== 'review'" class="text-xs text-muted">
              {{
                $t(
                  hasActiveFilter
                    ? "entries.try_another_filter"
                    : ledger.monthClosed
                      ? "entries.no_bills_in_closed_month"
                      : "dashboard.add_your_first_bill_to_start_tracking_together",
                )
              }}
            </p>
          </div>
          <UButton
            v-if="hasActiveFilter && ledgerMode !== 'review'"
            :label="$t('common.clear_filters')"
            color="neutral"
            variant="outline"
            size="sm"
            @click="clearFilters"
          />
        </div>
      </div>

      <UDrawer
        v-model:open="detailOpen"
        :dismissible="!savingClear"
        fixed
        :ui="{
          content: 'rounded-t-2xl',
          container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
        }"
        @after:leave="flushDetailAction"
      >
        <template #body>
          <div v-if="detailEntry" class="space-y-4">
            <div class="flex items-start gap-3">
              <div
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
              >
                <UIcon :name="detailEntry.icon" class="size-5" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-base font-bold wrap-anywhere text-highlighted">
                    {{ detailEntry.title }}
                  </p>
                  <UBadge
                    v-if="detailEntry.badge"
                    :label="detailEntry.badge.label"
                    :color="detailEntry.badge.color"
                    variant="subtle"
                    size="xs"
                    class="rounded-full"
                  />
                </div>
                <p class="mt-0.5 text-xs text-muted">
                  {{ detailEntry.dateFormatted }} · {{ $t("common.paid_by") }}
                  {{ detailEntry.payerName }} · {{ detailEntry.formattedAmount }}
                </p>
              </div>
            </div>

            <div class="space-y-2 rounded-xl bg-elevated p-3.5">
              <p class="text-xs font-semibold text-muted">{{ $t("entries.split_breakdown") }}</p>
              <div
                v-for="row in detailEntry.breakdown"
                :key="row.membershipId"
                class="flex items-center justify-between gap-3 text-sm tabular-nums"
              >
                <span class="min-w-0 font-medium wrap-anywhere text-highlighted">
                  {{ row.name }}
                  <span v-if="row.isYou" class="font-normal text-muted">{{
                    $t("common.you_2")
                  }}</span>
                </span>
                <span class="shrink-0 font-medium text-toned">{{ row.formattedShare }}</span>
              </div>
            </div>

            <div
              v-if="
                !ledger?.monthClosed && (detailEntry.clearUndoRequestedAt || detailCanRequestUndo)
              "
              class="space-y-2"
            >
              <template v-if="detailEntry.clearUndoRequestedAt">
                <p class="text-sm text-muted">{{ $t("entries.clear_undo_waiting") }}</p>
                <div v-if="isAdmin" class="space-y-1.5">
                  <UButton
                    :label="$t('entries.approve_undo')"
                    block
                    class="min-h-11"
                    :disabled="savingClear"
                    @click="reviewUndo(detailEntry, 'approve_undo')"
                  />
                  <UButton
                    :label="$t('entries.decline_undo')"
                    color="neutral"
                    variant="ghost"
                    block
                    class="min-h-11"
                    :disabled="savingClear"
                    @click="reviewUndo(detailEntry, 'decline_undo')"
                  />
                </div>
              </template>
              <UButton
                v-else
                :label="$t('entries.request_clear_undo')"
                color="neutral"
                variant="outline"
                block
                class="min-h-11"
                :loading="savingClear"
                @click="saveClearing({ action: 'request_undo', entryId: detailEntry.id })"
              />
            </div>

            <div v-if="detailHasActions" class="divide-y divide-default border-t border-default">
              <button
                v-if="detailCanClear"
                type="button"
                class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-highlighted hover:bg-muted"
                @click="confirmSingleClear(detailEntry)"
              >
                <UIcon name="i-lucide-circle-check" class="size-4.5 shrink-0 text-toned" />
                <span>{{ $t("entries.clear_bill") }}</span>
              </button>

              <button
                v-if="detailCanPublish"
                type="button"
                class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-highlighted hover:bg-muted disabled:opacity-50"
                :disabled="publishingId === detailEntry.id"
                @click="onPublish(detailEntry)"
              >
                <UIcon
                  :name="
                    publishingId === detailEntry.id ? 'i-lucide-loader-circle' : 'i-lucide-send'
                  "
                  class="size-4.5 shrink-0 text-toned"
                  :class="{ 'animate-spin': publishingId === detailEntry.id }"
                />
                <span>{{ $t("entries.publish_bill") }}</span>
              </button>

              <button
                v-if="detailCanEdit"
                type="button"
                class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-highlighted hover:bg-muted"
                @click="editFromDetail"
              >
                <UIcon name="i-lucide-pencil" class="size-4.5 shrink-0 text-toned" />
                <span>{{ $t("entries.edit_bill") }}</span>
              </button>

              <button
                v-if="detailCanEditTemplate"
                type="button"
                class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-highlighted hover:bg-muted"
                @click="editTemplateFromDetail"
              >
                <UIcon name="i-lucide-repeat-2" class="size-4.5 shrink-0 text-toned" />
                <span>{{ $t("entries.edit_recurring_template") }}</span>
              </button>

              <button
                v-if="detailCanEdit"
                type="button"
                class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium text-error hover:bg-muted"
                @click="removeFromDetail"
              >
                <UIcon name="i-lucide-trash-2" class="size-4.5 shrink-0" />
                <span>{{ $t("entries.delete_bill") }}</span>
              </button>
            </div>
          </div>
        </template>
      </UDrawer>

      <RemoveModal
        v-model:open="clearConfirmationOpen"
        :title="$t('entries.clear_bill_count', confirmingClearIds.length)"
        :description="$t('entries.clear_bill_description')"
        :confirm-label="$t('entries.clear_bill_count', confirmingClearIds.length)"
        :on-delete="() => saveClearing({ action: 'clear', entryIds: confirmingClearIds })"
        @after:leave="openPendingClearingResult"
      />

      <ClearingResultDrawer
        v-model:open="clearResultOpen"
        :result="clearedBatch"
        :room-name="room.name"
        :members="transferMembers"
        :can-clear-more="!!canSelectBills && !savingClear"
        @clear-more="clearMoreBills"
      />

      <RoomBillForm
        v-model:open="formOpen"
        :room-id="room.id"
        :members="ledger?.members ?? []"
        :former-attendees="ledger?.formerAttendees"
        :categories="ledger?.categories ?? []"
        :blocked-category-ids="blockedCategoryIds"
        :blocked-category-month="selectedMonth"
        :initial-date="initialDate"
        :entry="editing"
        :loading="status === 'idle' || status === 'pending'"
        :load-error="loadFailed"
        :month-closed="!!ledger?.monthClosed"
        @refresh="onMutated"
      />

      <RemoveModal
        v-model:open="removeOpen"
        :title="$t('entries.delete_this_bill')"
        :description="
          $t('entries.this_bill_and_its_split_will_be_permanently_removed_from_the_room')
        "
        :on-delete="onRemoveEntry"
      />
    </template>

    <template v-if="!ledger?.monthClosed && ledgerMode !== 'review'" #footer>
      <UButton
        v-if="selectingBills"
        :label="$t('entries.clear_bill_count', selectedBillIds.length)"
        size="lg"
        block
        class="mx-auto min-h-12 max-w-xl"
        :disabled="!selectedBillIds.length"
        @click="confirmingClearIds = selectedBillIds"
      />
      <UButton
        v-else
        icon="i-lucide-plus"
        :label="$t('common.add_bill')"
        size="lg"
        block
        class="mx-auto min-h-12 max-w-xl"
        :disabled="status === 'pending' && !ledger"
        @click="addBill"
      />
    </template>
  </USlideover>
</template>
