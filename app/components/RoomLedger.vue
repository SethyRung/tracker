<script setup lang="ts">
import { CalendarDate, today } from "@internationalized/date";
import { CURRENCIES, type Currency } from "#shared/types/money";
import { BPS_TOTAL, bpsToPercent } from "#shared/types/weight";
import { overviewCsv, summarizeOverviewEntries } from "#shared/utils/overview";
import type RoomBillForm from "./RoomBillForm.vue";

const props = defineProps<{
  room: { id: string; name: string; role: string; usdEnabled: boolean; khrEnabled: boolean };
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: []; editTemplate: [categoryId: string | null] }>();

const { t, locale } = useI18n();
const { user } = useUserSession();
const toast = useToast();

const currentMonth = monthKey();
const selectedMonth = ref(currentMonth);
const maxMonth = today(PHNOM_PENH_TZ);
const filters = reactive({ currency: "all", categoryId: "all", search: "" });

function toMonthDate(key: string) {
  const [year, monthNumber] = key.split("-").map(Number);
  return new CalendarDate(year!, monthNumber!, 1);
}

const monthDate = computed({
  get: () => toMonthDate(selectedMonth.value),
  set(value) {
    if (!value || !("year" in value) || !("month" in value)) return;
    const key = `${value.year}-${String(value.month).padStart(2, "0")}`;
    if (!isValidMonthKey(key) || key > monthKey() || key === selectedMonth.value) return;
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
const isAdmin = computed(() => props.room.role === "admin");

type OverviewData = NonNullable<typeof overview.value>;
type RawEntry = OverviewData["entries"][number];
type RawMember = OverviewData["members"][number];

function buildBreakdown(
  entry: RawEntry,
  memberById: Map<string, RawMember>,
  joinedAtByMember: Map<string, number>,
) {
  const shares = new Map<string, number>();
  let sumFloor = 0;
  for (const weight of entry.weights) {
    const share = Math.floor((entry.amountMinor * weight.weightBps) / BPS_TOTAL);
    shares.set(weight.membershipId, share);
    sumFloor += share;
  }

  const remainder = entry.amountMinor - sumFloor;
  const first = entry.weights[0];
  if (remainder > 0 && first) {
    let target = first.membershipId;
    for (const weight of entry.weights) {
      const targetJoined = joinedAtByMember.get(target);
      const nextJoined = joinedAtByMember.get(weight.membershipId);
      if (targetJoined !== undefined && nextJoined !== undefined && nextJoined < targetJoined) {
        target = weight.membershipId;
      }
    }
    shares.set(target, (shares.get(target) ?? 0) + remainder);
  }

  return entry.weights.map((weight) => {
    const member = memberById.get(weight.membershipId);
    const name = member
      ? member.nickname || member.userName || t("common.member")
      : t("common.former_roommate");
    const percent = bpsToPercent(weight.weightBps);
    const percentLabel = Number.isInteger(percent) ? String(percent) : percent.toFixed(2);
    return {
      membershipId: weight.membershipId,
      name,
      isYou: member?.userId != null && member.userId === user.value?.id,
      percentLabel,
      formattedShare: formatMoney({
        amount_minor: shares.get(weight.membershipId) ?? 0,
        currency: entry.currency,
      }),
    };
  });
}

const ledger = computed(() => {
  const result = overview.value;
  if (!result) return;

  const memberById = new Map(result.members.map((member) => [member.id, member]));
  const joinedAtByMember = new Map(
    result.members.map((member) => [member.id, new Date(member.joinedAt).getTime()]),
  );
  const categoryById = new Map(result.categories.map((category) => [category.id, category]));
  const currentMembershipId = result.members.find((member) => member.userId === user.value?.id)?.id;
  const settlementMembers = result.members.map((member) => ({
    id: member.id,
    joinedAt: new Date(member.joinedAt),
    leftAt: member.leftAt ? new Date(member.leftAt) : null,
  }));

  const entries = result.entries
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((entry) => {
      const category = entry.categoryId ? categoryById.get(entry.categoryId) : undefined;
      const categoryName = category?.name || t("dashboard.uncategorized");
      const payer = memberById.get(entry.paidByMembershipId);
      const payerName = payer
        ? payer.nickname || payer.userName || t("common.member")
        : t("common.former_roommate");
      const customSplit = entry.weights.some(
        (weight) => Math.abs(weight.weightBps - entry.weights[0]!.weightBps) > 1,
      );
      const recurring = !!entry.templateId || category?.recurringType === "recurring";
      const breakdown = buildBreakdown(entry, memberById, joinedAtByMember);

      const ratio = entry.weights
        .map((weight) => {
          const percent = bpsToPercent(weight.weightBps);
          return Number.isInteger(percent) ? String(percent) : percent.toFixed(1);
        })
        .join("/");

      const splitSummary =
        entry.weights.length === 2
          ? t("entries.split_ratio", { ratio })
          : entry.weights.length === 1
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
          text: `+${formatMoney({ amount_minor: userBalance.net, currency: entry.currency })}`,
          positive: true,
        };
      } else if (userBalance && userBalance.owed > 0) {
        impact = {
          text: `${t("dashboard.your_share")} ${formatMoney({ amount_minor: userBalance.owed, currency: entry.currency })}`,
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
        customSplit,
        recurring,
        splitSummary,
        breakdown,
        searchAttendees: breakdown.map((item) => item.name).join(" "),
        formattedAmount: formatMoney({ amount_minor: entry.amountMinor, currency: entry.currency }),
        shortDate: zonedDate.format("MMM D"),
        dateFormatted: zonedDate.format("MMM D, YYYY"),
        impact,
        badge:
          entry.status === "draft"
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
  const currencies: Currency[] = enabled.length ? enabled : [...CURRENCIES];

  const categoryItems = [
    { id: "all", label: t("categories.all") },
    ...result.categories.map((category) => ({
      id: category.id,
      label: category.name,
    })),
  ];
  if (entries.some((entry) => !entry.categoryId)) {
    categoryItems.push({ id: "uncategorized", label: t("dashboard.uncategorized") });
  }

  return {
    members: result.members as InstanceType<typeof RoomBillForm>["$props"]["members"],
    categories: result.categories,
    entries,
    currencies,
    currencyItems: [
      { label: t("categories.all"), value: "all" },
      ...currencies.map((currency) => ({ label: currency, value: currency })),
    ],
    categoryItems,
    monthClosed: result.snapshot.status === "closed",
  };
});

type LedgerEntry = NonNullable<typeof ledger.value>["entries"][number];

const activeSearch = computed(() => filters.search.trim().toLocaleLowerCase(locale.value));

const visible = computed(() => {
  const entries = (ledger.value?.entries ?? []).filter(
    (entry) =>
      (filters.currency === "all" || entry.currency === filters.currency) &&
      (filters.categoryId === "all" ||
        entry.categoryId === filters.categoryId ||
        (filters.categoryId === "uncategorized" && !entry.categoryId)) &&
      (!activeSearch.value ||
        [entry.title, entry.categoryName, entry.payerName, entry.searchAttendees].some((value) =>
          value.toLocaleLowerCase(locale.value).includes(activeSearch.value),
        )),
  );
  return {
    entries,
    totals: summarizeOverviewEntries(entries),
  };
});

const hasActiveFilter = computed(
  () => filters.currency !== "all" || filters.categoryId !== "all" || !!activeSearch.value,
);
const loadFailed = computed(
  () => status.value === "error" || (status.value === "success" && !ledger.value),
);

const editing = shallowRef<LedgerEntry | null>(null);
const formOpen = ref(false);
const detailOpen = ref(false);
const detailEntry = shallowRef<LedgerEntry | null>(null);
const entryToRemove = shallowRef<LedgerEntry | null>(null);
const publishingId = ref<string | null>(null);

const removeOpen = computed({
  get: () => entryToRemove.value !== null,
  set: (value: boolean) => {
    if (!value) entryToRemove.value = null;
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
    (isAdmin.value || (entry.status === "published" && entry.createdByUserId === user.value?.id))
  );
}

const detailCanPublish = computed(
  () =>
    !!detailEntry.value &&
    isAdmin.value &&
    detailEntry.value.status === "draft" &&
    !ledger.value?.monthClosed,
);
const detailCanEdit = computed(() => !!detailEntry.value && canEdit(detailEntry.value));
const detailCanEditTemplate = computed(
  () => !!detailEntry.value && isAdmin.value && detailEntry.value.recurring,
);
const detailHasActions = computed(
  () => detailCanPublish.value || detailCanEdit.value || detailCanEditTemplate.value,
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
  if (!run && !detailOpen.value) detailEntry.value = null;
  run?.();
}

function runAfterDetailCloses(action: () => void) {
  pendingDetailAction = action;
  detailOpen.value = false;
  detailActionTimer = setTimeout(flushDetailAction, 700);
}

function openDetail(entry: LedgerEntry) {
  detailEntry.value = entry;
  detailOpen.value = true;
}

function addBill() {
  if (status.value === "success" && ledger.value?.monthClosed) return;
  editing.value = null;
  formOpen.value = true;
}

function editFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !canEdit(entry)) return;
  runAfterDetailCloses(() => {
    editing.value = entry;
    formOpen.value = true;
  });
}

function editTemplateFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !isAdmin.value || !entry.recurring) return;
  runAfterDetailCloses(() => {
    emit("editTemplate", entry.categoryId);
  });
}

function removeFromDetail() {
  const entry = detailEntry.value;
  if (!entry || !canEdit(entry)) return;
  runAfterDetailCloses(() => {
    entryToRemove.value = entry;
  });
}

async function onPublish(entry: LedgerEntry) {
  if (publishingId.value || !canEdit(entry) || !isAdmin.value || entry.status !== "draft") return;
  publishingId.value = entry.id;
  try {
    const res = await $fetch(`/api/rooms/${props.room.id}/entries/${entry.id}/publish`, {
      method: "POST",
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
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
      description: getErrorMessage(error, t("common.please_try_again")),
      color: "error",
    });
  } finally {
    publishingId.value = null;
  }
}

async function onRemoveEntry(close: () => void) {
  const entry = entryToRemove.value;
  if (!entry || !canEdit(entry)) return;
  try {
    const res = await $fetch(`/api/rooms/${props.room.id}/entries/${entry.id}`, {
      method: "DELETE",
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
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
      description: getErrorMessage(error, t("common.please_try_again")),
      color: "error",
    });
  }
}

async function onMutated() {
  emit("refresh");
  await refresh();
}

function clearFilters() {
  Object.assign(filters, { currency: "all", categoryId: "all", search: "" });
}

function exportCsv() {
  if (status.value !== "success" || !visible.value.entries.length) return;
  const csv = overviewCsv(
    visible.value.entries.map((entry) => ({
      ...entry,
      description: entry.title,
      category: entry.categoryName,
      paidBy: entry.payerName,
    })),
  );
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `tracker-ledger-${props.room.id}-${selectedMonth.value}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

watch(
  open,
  (shown) => {
    if (shown) {
      void refresh();
      return;
    }
    clearFilters();
    formOpen.value = false;
    detailOpen.value = false;
    detailEntry.value = null;
    entryToRemove.value = null;
    editing.value = null;
  },
  { immediate: true },
);

watch(selectedMonth, () => {
  clearFilters();
  formOpen.value = false;
  detailOpen.value = false;
  detailEntry.value = null;
  entryToRemove.value = null;
  if (open.value) void refresh();
});

watch(
  () => props.room.id,
  () => {
    selectedMonth.value = monthKey();
    clearFilters();
    formOpen.value = false;
    detailOpen.value = false;
    detailEntry.value = null;
    entryToRemove.value = null;
    if (open.value) void refresh();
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
  if (!isOpen) editing.value = null;
});

onBeforeUnmount(() => {
  pendingDetailAction = null;
  if (detailActionTimer) clearTimeout(detailActionTimer);
});
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.ledger')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :ui="fullscreenModalUi"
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
          v-model="filters.search"
          type="search"
          icon="i-lucide-search"
          color="neutral"
          size="lg"
          class="w-full"
          :placeholder="$t('entries.search_ledger_placeholder')"
          :ui="{ base: 'min-h-11' }"
        />

        <UTabs
          v-if="ledger && ledger.currencies.length > 1"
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

        <div v-if="ledger" class="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5">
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

        <UAlert
          v-if="loadFailed"
          icon="i-lucide-circle-alert"
          color="error"
          variant="subtle"
          :title="$t('entries.could_not_load_ledger')"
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
          v-else-if="visible.entries.length"
          class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
        >
          <li v-for="entry in visible.entries" :key="entry.id">
            <button
              type="button"
              class="flex min-h-18 w-full items-center gap-2.5 px-3 py-2.5 text-start hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-elevated sm:gap-3"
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

              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
            </button>
          </li>
        </ul>

        <div v-else class="space-y-3 rounded-xl border border-default px-4 py-10 text-center">
          <div class="mx-auto grid size-10 place-items-center rounded-lg bg-elevated text-muted">
            <UIcon name="i-lucide-receipt-text" class="size-5" />
          </div>
          <div class="space-y-1">
            <p class="text-sm font-semibold text-highlighted">
              {{ $t(hasActiveFilter ? "entries.no_matching_bills" : "common.no_bills_this_month") }}
            </p>
            <p class="text-xs text-muted">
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
            v-if="hasActiveFilter"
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
        handle-only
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
                <span class="min-w-0 truncate font-medium text-highlighted">
                  {{ row.name }}
                  <span v-if="row.isYou" class="font-normal text-muted">{{
                    $t("common.you_2")
                  }}</span>
                </span>
                <span class="shrink-0 font-medium text-toned">
                  {{ row.percentLabel }}% · {{ row.formattedShare }}
                </span>
              </div>
            </div>

            <div v-if="detailHasActions" class="divide-y divide-default border-t border-default">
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

      <RoomBillForm
        v-model:open="formOpen"
        :room-id="room.id"
        :members="ledger?.members ?? []"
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

    <template v-if="!ledger?.monthClosed" #footer>
      <UButton
        icon="i-lucide-plus"
        :label="$t('common.add_bill')"
        size="lg"
        block
        class="mx-auto min-h-12 max-w-xl"
        :disabled="status === 'pending' && !ledger"
        @click="addBill"
      />
    </template>
  </UModal>
</template>
