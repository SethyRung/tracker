<script setup lang="ts">
import { CalendarDate, today } from "@internationalized/date";
import { CURRENCIES, type Currency } from "#shared/types/money";
import { summarizeOverviewEntries } from "#shared/utils/overview";

const props = defineProps<{
  room: { id: string; name: string; role: string; usdEnabled: boolean; khrEnabled: boolean };
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: [] }>();

const { t, locale } = useI18n();
const { user } = useUserSession();
const toast = useToast();

const selectedMonth = ref(monthKey());
const maxMonth = today(PHNOM_PENH_TZ);
const activeCurrency = ref<Currency>(props.room.usdEnabled ? "USD" : "KHR");
const closeDrawerOpen = ref(false);
const updatingMonth = ref(false);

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

const monthShortLabel = computed(() =>
  toDayJS(selectedMonth.value, "YYYY-MM").locale(locale.value).format("MMM YYYY"),
);
const monthFullLabel = computed(() =>
  toDayJS(selectedMonth.value, "YYYY-MM").locale(locale.value).format("MMMM YYYY"),
);

const {
  data: overviewData,
  status: overviewStatus,
  refresh: refreshOverview,
} = useLazyFetch(() => `/api/rooms/${props.room.id}/overview`, {
  query: () => ({ month: selectedMonth.value }),
  server: false,
  immediate: false,
});

const {
  data: settleData,
  status: settleStatus,
  refresh: refreshSettle,
} = useLazyFetch(() => `/api/rooms/${props.room.id}/settle/${selectedMonth.value}`, {
  server: false,
  immediate: false,
});

function refreshAll() {
  return Promise.all([refreshOverview(), refreshSettle()]);
}

const isAdmin = computed(() => props.room.role === "admin");
const overview = computed(() =>
  isSuccessResponse(overviewData.value) ? overviewData.value.data : undefined,
);
const settlement = computed(() =>
  isSuccessResponse(settleData.value) ? settleData.value.data : undefined,
);
const loadFailed = computed(
  () =>
    overviewStatus.value === "error" ||
    settleStatus.value === "error" ||
    (overviewStatus.value === "success" && !overview.value) ||
    (settleStatus.value === "success" && !settlement.value),
);

const summary = computed(() => {
  if (!overview.value || !settlement.value) return;

  const { entries, members, categories, snapshot } = overview.value;
  const totals = summarizeOverviewEntries(entries);
  const enabled = CURRENCIES.filter(
    (currency) =>
      (currency === "USD" && props.room.usdEnabled) ||
      (currency === "KHR" && props.room.khrEnabled) ||
      (currency === "USD"
        ? settlement.value!.usd.hasActivity
        : settlement.value!.khr.hasActivity) ||
      entries.some((entry) => entry.currency === currency),
  );
  const currencies: Currency[] = enabled.length ? enabled : [...CURRENCIES];

  return {
    entries,
    members,
    categories,
    settlement: settlement.value,
    monthClosed: snapshot.status === "closed",
    totals,
    currencies,
    currencyItems: currencies.map((currency) => ({ label: currency, value: currency })),
  };
});

watch(
  () => summary.value?.currencies,
  (currencies) => {
    if (currencies?.length && !currencies.includes(activeCurrency.value)) {
      activeCurrency.value = currencies[0]!;
    }
  },
  { immediate: true },
);

const activePlan = computed(() => {
  if (!summary.value) return;
  return activeCurrency.value === "USD"
    ? summary.value.settlement.usd
    : summary.value.settlement.khr;
});

const activeTransferTotal = computed(() => {
  const minor = (activePlan.value?.suggestTransfer ?? []).reduce(
    (sum, transfer) => sum + transfer.amountMinor,
    0,
  );
  return formatMoney({ amount_minor: minor, currency: activeCurrency.value });
});

const memberMeta = computed(() => {
  const map = new Map<
    string,
    { userId: string | null; avatarUrl: string | null; color: string | null }
  >();
  for (const member of summary.value?.members ?? []) {
    map.set(member.id, {
      userId: member.userId,
      avatarUrl: member.avatarUrl ?? null,
      color: member.color ?? null,
    });
  }
  for (const member of activePlan.value?.members ?? []) {
    const existing = map.get(member.membershipId);
    map.set(member.membershipId, {
      userId: existing?.userId ?? null,
      avatarUrl: existing?.avatarUrl ?? null,
      color: existing?.color ?? member.color ?? null,
    });
  }
  return map;
});

const categoryBreakdown = computed(() => {
  if (!summary.value) return [];
  const categoryById = new Map(
    summary.value.categories.map((category) => [category.id, category.name]),
  );
  const groups = new Map<string, { name: string; count: number; amountMinor: number }>();

  for (const entry of summary.value.entries) {
    if (entry.status !== "published" || entry.currency !== activeCurrency.value) continue;
    const key = entry.categoryId ?? "__uncategorized__";
    const name =
      (entry.categoryId && categoryById.get(entry.categoryId)) || t("dashboard.uncategorized");
    const current = groups.get(key) ?? { name, count: 0, amountMinor: 0 };
    current.count += 1;
    current.amountMinor += entry.amountMinor;
    groups.set(key, current);
  }

  const total = summary.value.totals[activeCurrency.value].amountMinor;
  return [...groups.entries()]
    .map(([id, item]) => ({
      id,
      name: item.name,
      icon: categoryIcon(item.name),
      count: item.count,
      amountMinor: item.amountMinor,
      formatted: formatMoney({ amount_minor: item.amountMinor, currency: activeCurrency.value }),
      percent: total > 0 ? Math.round((item.amountMinor / total) * 100) : 0,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor || a.name.localeCompare(b.name));
});

function isYou(membershipId: string) {
  const uid = memberMeta.value.get(membershipId)?.userId;
  return uid != null && uid === user.value?.id;
}

function avatarSrc(membershipId: string) {
  return memberMeta.value.get(membershipId)?.avatarUrl || undefined;
}

function avatarStyle(color: string | null | undefined) {
  return color ? { backgroundColor: `color-mix(in srgb, ${color} 22%, var(--ui-bg))` } : undefined;
}

function memberColor(membershipId: string) {
  return memberMeta.value.get(membershipId)?.color ?? null;
}

function signedBalance(balance: number, formatted: string) {
  return balance > 0 ? `+${formatted}` : formatted;
}

async function runMonthAction(action: "close" | "reopen") {
  if (!isAdmin.value || updatingMonth.value) return;
  updatingMonth.value = true;
  try {
    const res = await $fetch(
      `/api/rooms/${props.room.id}/months/${selectedMonth.value}/${action}`,
      {
        method: "POST",
      },
    );
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    closeDrawerOpen.value = false;
    await refreshAll();
    emit("refresh");
    toast.add({
      icon: "i-lucide-circle-check",
      color: "success",
      title: action === "close" ? t("common.month_closed") : t("common.month_reopened"),
      description: t(
        action === "close"
          ? "settlement.no_further_edits_or_deletions_are_allowed_for_this_month"
          : "settlement.you_can_now_make_edits_and_deletions_again",
      ),
    });
  } catch (error) {
    toast.add({
      color: "error",
      title: t("common.could_not_update_month"),
      description: getErrorMessage(error, t("common.please_try_again")),
    });
  } finally {
    updatingMonth.value = false;
  }
}

watch(
  open,
  (shown) => {
    if (shown) {
      void refreshAll();
      return;
    }
    closeDrawerOpen.value = false;
  },
  { immediate: true },
);

watch(selectedMonth, () => {
  closeDrawerOpen.value = false;
  if (open.value) void refreshAll();
});

watch(
  () => props.room.id,
  () => {
    selectedMonth.value = monthKey();
    closeDrawerOpen.value = false;
    if (open.value) void refreshAll();
  },
);
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.summary')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <p class="min-w-0 truncate text-base font-semibold text-highlighted">{{ room.name }}</p>
            <UBadge
              v-if="summary"
              :label="$t(summary.monthClosed ? 'common.closed' : 'months.open')"
              :color="summary.monthClosed ? 'neutral' : 'success'"
              :icon="summary.monthClosed ? 'i-lucide-lock' : 'i-lucide-circle-dot'"
              variant="subtle"
              size="sm"
              class="rounded-full"
            />
          </div>

          <UPopover>
            <UButton
              icon="i-lucide-calendar"
              trailing-icon="i-lucide-chevron-down"
              :label="monthShortLabel"
              color="neutral"
              variant="outline"
              :disabled="overviewStatus === 'pending' || settleStatus === 'pending'"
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
          v-if="summary?.monthClosed"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="$t('common.month_closed')"
          :description="
            $t('months.no_edits_deletes_or_publishes_until_an_admin_reopens_this_month')
          "
        />

        <UAlert
          v-if="loadFailed"
          icon="i-lucide-circle-alert"
          color="error"
          variant="subtle"
          :title="$t('settlement.could_not_load_settlement')"
          :actions="[
            {
              label: $t('common.try_again'),
              color: 'error',
              variant: 'outline',
              onClick: () => refreshAll(),
            },
          ]"
        />

        <div v-else-if="!summary" class="space-y-4">
          <USkeleton class="h-20 rounded-xl" />
          <USkeleton class="h-10 rounded-lg" />
          <USkeleton class="h-28 rounded-xl" />
          <USkeleton class="h-44 rounded-xl" />
        </div>

        <template v-else>
          <div
            class="grid divide-x divide-default rounded-xl border border-default bg-default"
            :class="summary.currencies.length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
          >
            <div
              v-for="currency in summary.currencies"
              :key="currency"
              class="min-w-0 space-y-0.5 px-3.5 py-3"
            >
              <p class="text-xs text-muted">{{ $t("months.currency_spent", { currency }) }}</p>
              <p class="text-lg font-bold text-highlighted tabular-nums sm:text-xl">
                {{ formatMoney({ amount_minor: summary.totals[currency].amountMinor, currency }) }}
              </p>
              <p class="text-xs text-muted">
                {{ $t("categories.bill_count", summary.totals[currency].count) }}
              </p>
            </div>
          </div>

          <UTabs
            v-if="summary.currencies.length > 1"
            v-model="activeCurrency"
            :items="summary.currencyItems"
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

          <div
            v-if="activePlan && !activePlan.hasActivity"
            class="space-y-2 rounded-xl border border-default px-4 py-10 text-center"
          >
            <div class="mx-auto grid size-10 place-items-center rounded-lg bg-elevated text-muted">
              <UIcon name="i-lucide-receipt-text" class="size-5" />
            </div>
            <p class="text-sm font-semibold text-highlighted">
              {{ $t("settlement.no_currency_activity", { currency: activeCurrency }) }}
            </p>
            <p class="text-xs text-muted">
              {{ $t("settlement.balances_will_appear_when_bills_are_published_this_month") }}
            </p>
          </div>

          <template v-else-if="activePlan">
            <section class="space-y-2">
              <div class="flex items-baseline justify-between gap-2">
                <h2 class="text-sm font-semibold text-toned">
                  {{ $t("settlement.suggested_transfers") }}
                </h2>
                <p class="text-xs text-muted tabular-nums">
                  {{ $t("settlement.to_settle_amount", { amount: activeTransferTotal }) }}
                </p>
              </div>

              <ul
                v-if="activePlan.suggestTransfer.length"
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="transfer in activePlan.suggestTransfer"
                  :key="`${transfer.fromMembershipId}-${transfer.toMembershipId}`"
                  class="flex items-center justify-between gap-3 px-3 py-3"
                >
                  <div class="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
                    <UAvatar
                      :src="avatarSrc(transfer.fromMembershipId)"
                      :text="payerInitials(transfer.fromName)"
                      size="xs"
                      class="rounded-lg"
                      :style="avatarStyle(memberColor(transfer.fromMembershipId))"
                      :ui="{ fallback: 'font-semibold text-highlighted' }"
                    />
                    <span class="truncate text-highlighted">{{ transfer.fromName }}</span>
                    <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0 text-muted" />
                    <UAvatar
                      :src="avatarSrc(transfer.toMembershipId)"
                      :text="payerInitials(transfer.toName)"
                      size="xs"
                      class="rounded-lg"
                      :style="avatarStyle(memberColor(transfer.toMembershipId))"
                      :ui="{ fallback: 'font-semibold text-highlighted' }"
                    />
                    <span class="truncate text-highlighted">{{ transfer.toName }}</span>
                  </div>

                  <span class="shrink-0 text-sm font-bold text-highlighted tabular-nums">
                    {{ transfer.amountFormatted }}
                  </span>
                </li>
              </ul>

              <div
                v-else
                class="flex items-center gap-2.5 rounded-xl border border-default bg-default px-3.5 py-3 text-sm text-muted"
              >
                <UIcon name="i-lucide-circle-check" class="size-4 shrink-0 text-success" />
                <p>{{ $t("common.everyone_is_even_no_transfers_needed") }}</p>
              </div>
            </section>

            <section class="space-y-2">
              <h2 class="text-sm font-semibold text-toned">
                {{ $t("settlement.roommate_balances") }}
              </h2>

              <ul
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="member in activePlan.members"
                  :key="member.membershipId"
                  class="flex items-center justify-between gap-3 px-3 py-3"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UAvatar
                      :src="avatarSrc(member.membershipId)"
                      :text="payerInitials(member.name)"
                      size="md"
                      class="shrink-0 rounded-xl"
                      :style="avatarStyle(member.color ?? memberColor(member.membershipId))"
                      :ui="{ fallback: 'font-semibold text-highlighted' }"
                    />
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-highlighted">
                        {{ member.name }}
                        <span v-if="isYou(member.membershipId)" class="font-normal text-muted">
                          {{ $t("common.you_2") }}
                        </span>
                      </p>
                      <p class="truncate text-xs text-muted tabular-nums">
                        {{
                          $t("months.paid_and_share", {
                            paid: member.paidFormatted,
                            share: member.owedFormatted,
                          })
                        }}
                      </p>
                    </div>
                  </div>

                  <div class="shrink-0 text-end tabular-nums">
                    <p
                      class="text-sm font-bold"
                      :class="
                        member.balance > 0
                          ? 'text-success'
                          : member.balance < 0
                            ? 'text-error'
                            : 'text-muted'
                      "
                    >
                      {{ signedBalance(member.balance, member.balanceFormatted) }}
                    </p>
                    <p class="text-xs text-muted">
                      {{
                        $t(
                          member.balance > 0
                            ? "months.gets_back"
                            : member.balance < 0
                              ? "months.owes"
                              : "months.even",
                        )
                      }}
                    </p>
                  </div>
                </li>
              </ul>
            </section>

            <section v-if="categoryBreakdown.length" class="space-y-2">
              <div class="flex items-baseline justify-between gap-2">
                <h2 class="text-sm font-semibold text-toned">
                  {{ $t("months.spending_by_category") }}
                </h2>
                <p class="text-xs text-muted">{{ activeCurrency }}</p>
              </div>

              <ul
                class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
              >
                <li
                  v-for="item in categoryBreakdown"
                  :key="item.id"
                  class="flex items-center justify-between gap-3 px-3 py-3"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <div
                      class="grid size-9 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
                    >
                      <UIcon :name="item.icon" class="size-4.5" />
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-highlighted">{{ item.name }}</p>
                      <p class="text-xs text-muted">
                        {{ $t("categories.bill_count", item.count) }}
                      </p>
                    </div>
                  </div>

                  <div class="shrink-0 text-end tabular-nums">
                    <p class="text-sm font-bold text-highlighted">{{ item.formatted }}</p>
                    <p class="text-xs text-muted">{{ item.percent }}%</p>
                  </div>
                </li>
              </ul>
            </section>
          </template>
        </template>
      </div>

      <UDrawer
        v-model:open="closeDrawerOpen"
        handle-only
        fixed
        :dismissible="!updatingMonth"
        :ui="{
          content: 'rounded-t-2xl',
          container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
        }"
      >
        <template #body>
          <div class="space-y-4">
            <div class="flex items-center gap-3">
              <div
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
              >
                <UIcon name="i-lucide-lock" class="size-5" />
              </div>
              <div class="min-w-0">
                <p class="text-base font-bold text-highlighted">
                  {{ $t("months.close_month_question", { month: monthFullLabel }) }}
                </p>
                <p class="text-xs text-muted">{{ $t("settlement.after_closing") }}</p>
              </div>
            </div>

            <ul
              class="list-disc space-y-1.5 rounded-xl bg-elevated py-3 ps-8 pe-4 text-sm text-toned"
            >
              <li>{{ $t("settlement.no_edits_or_deletions") }}</li>
              <li>{{ $t("settlement.settlement_is_locked") }}</li>
              <li>{{ $t("settlement.you_can_re_open_later_if_needed") }}</li>
            </ul>
          </div>
        </template>

        <template #footer>
          <UButton
            :label="$t('common.close_month')"
            size="lg"
            block
            :loading="updatingMonth"
            class="min-h-12"
            @click="runMonthAction('close')"
          />
          <UButton
            :label="$t('common.cancel')"
            color="neutral"
            variant="ghost"
            size="lg"
            block
            :disabled="updatingMonth"
            class="min-h-11"
            @click="closeDrawerOpen = false"
          />
        </template>
      </UDrawer>
    </template>

    <template v-if="isAdmin && summary" #footer>
      <UButton
        v-if="!summary.monthClosed"
        icon="i-lucide-lock"
        :label="$t('common.close_month')"
        size="lg"
        block
        class="mx-auto min-h-12 max-w-xl"
        @click="closeDrawerOpen = true"
      />
      <UButton
        v-else
        icon="i-lucide-lock-open"
        :label="$t('months.reopen_month')"
        color="neutral"
        variant="outline"
        size="lg"
        block
        :loading="updatingMonth"
        class="mx-auto min-h-12 max-w-xl"
        @click="runMonthAction('reopen')"
      />
    </template>
  </UModal>
</template>
