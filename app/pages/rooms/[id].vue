<script setup lang="ts">
import { gsap } from "gsap";
import { CURRENCIES } from "#shared/types/money";

useHead({ title: "Home · Tracker" });

definePageMeta({
  layout: "room",
});

const route = useRoute();
const { t, locale } = useI18n();
const { user } = useUserSession();

const name = computed(() => user.value?.name?.trim() || t("common.account"));
const roomId = computed(() => String(route.params.id));

const balancesVisible = ref(false);
const dashboard = useTemplateRef("dashboard");
const balanceFigures = useTemplateRef("balanceFigures");
const reducedMotion = usePreferredReducedMotion();
let dashboardMotion: gsap.MatchMedia | undefined;

const {
  room,
  monthLabel,
  greetingKey,
  overview,
  overviewStatus,
  monthClosed,
  viewerMembershipId,
  roomShortcuts,
  balanceActions,
  openOverlay,
  dashboardOverlay,
  unreadCount,
} = useRoomDashboard(roomId);

const { promptOnce } = useOneSignal();
onMounted(() => {
  if (user.value?.id) {
    void promptOnce(user.value.id);
  }

  if (dashboard.value && !route.query.sheet) {
    dashboardMotion = gsap.matchMedia(dashboard.value);
    dashboardMotion.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-dashboard-enter]", {
        y: 10,
        opacity: 0.65,
        duration: 0.3,
        ease: "power2.out",
        stagger: 0.045,
        clearProps: "opacity,transform",
      });
    });
  }
});

onBeforeUnmount(() => dashboardMotion?.revert());

watch(
  [balancesVisible, reducedMotion],
  ([visible, motion], _, onCleanup) => {
    if (!visible || motion === "reduce" || !balanceFigures.value) {
      return;
    }

    const tween = gsap.from(balanceFigures.value.querySelectorAll("dd"), {
      y: 5,
      opacity: 0.45,
      duration: 0.22,
      ease: "power2.out",
      stagger: 0.03,
      clearProps: "opacity,transform",
    });
    onCleanup(() => tween.revert());
  },
  { flush: "post" },
);

const balances = computed(() => {
  const settlement = overview.value?.settlement;
  const plans = { USD: settlement?.usd, KHR: settlement?.khr };
  return CURRENCIES.map((currency) => ({
    currency,
    amount:
      plans[currency]?.members.find((item) => item.membershipId === viewerMembershipId.value)
        ?.balance ?? 0,
  }));
});

const recentActivities = computed(() => {
  const result = overview.value;
  if (!result) {
    return [];
  }

  const categories = new Map(result.categories.map((item) => [item.id, item.name]));
  const members = new Map(result.members.map((item) => [item.id, item]));
  const settlementMembers = [...result.members, ...result.formerAttendees].map((item) => ({
    id: item.id,
    joinedAt: new Date(item.joinedAt),
    leftAt: item.leftAt ? new Date(item.leftAt) : null,
  }));

  const sorted = [...result.entries].sort(
    (a, b) =>
      new Date(b.date).getTime() - new Date(a.date).getTime() ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return sorted.slice(0, 5).map((entry) => {
    const categoryName =
      (entry.categoryId && categories.get(entry.categoryId)) || t("common.uncategorized");
    const payer = members.get(entry.paidByMembershipId);
    const payerName = payer?.nickname || payer?.userName || t("common.former_roommate");
    const date = toDayJS(entry.date).tz(PHNOM_PENH_TZ).locale(locale.value).format("MMM D");

    const userBalance = viewerMembershipId.value
      ? settle([entry], settlementMembers).balances.find(
          (item) => item.membershipId === viewerMembershipId.value,
        )
      : undefined;

    let impact: { text: string; positive: boolean } | null = null;
    if (userBalance && userBalance.net > 0) {
      impact = {
        text: `+ ${formatCurrency(roundDisplayMinor(userBalance.net, entry.currency), entry.currency)}`,
        positive: true,
      };
    } else if (userBalance && userBalance.net < 0) {
      impact = {
        text: `${t("common.your_share")} ${formatCurrency(roundDisplayMinor(-userBalance.net, entry.currency), entry.currency)}`,
        positive: false,
      };
    }

    return {
      id: entry.id,
      icon: categoryIcon(categoryName),
      title: entryTitle(entry.notes, categoryName),
      subtitle: `${date} · ${t("common.paid_by")} ${payerName}`,
      amount: formatCurrency(entry.amountMinor, entry.currency),
      impact,
      isDraft: entry.status === "draft",
    };
  });
});

function formatCurrency(amount: number, currency: Currency) {
  const formatted = formatMoney({ amount_minor: Math.abs(amount), currency }).replace(/\.00$/, "");
  return `${formatted[0]} ${formatted.slice(1)}`;
}

function balanceLabel(amount: number, currency: Currency) {
  const sign = amount > 0 ? "+ " : amount < 0 ? "- " : "";
  return `${sign}${formatCurrency(roundDisplayMinor(amount, currency), currency)}`;
}
</script>

<template>
  <div ref="dashboard" class="relative h-screen overflow-y-auto">
    <div
      class="sticky top-0 z-10 flex h-16 items-center justify-end gap-1 bg-default/90 px-4 backdrop-blur-md"
    >
      <UTheme
        :props="{
          button: {
            size: 'xl',
            color: 'neutral',
            variant: 'ghost',
            square: true,
          },
        }"
      >
        <UChip v-if="room" :show="unreadCount > 0" color="error" inset>
          <UButton
            icon="i-lucide-bell"
            :aria-label="$t('notifications.title')"
            @click="openOverlay('notifications')"
          />
        </UChip>

        <UButton v-if="room" icon="i-lucide-settings" @click="openOverlay('account')" />
      </UTheme>
    </div>

    <div class="px-4">
      <button
        type="button"
        class="flex h-14 w-fit max-w-full items-center gap-3 rounded-lg text-start"
        @click="openOverlay('account')"
      >
        <UAvatar
          icon="i-lucide-user-round"
          :src="user?.image || undefined"
          color="primary"
          size="3xl"
          class="size-12 bg-default ring-2 ring-primary/75 ring-inset"
          :ui="{ image: 'p-0.5' }"
        />

        <div class="min-w-0">
          <p class="text-sm text-muted">{{ $t(greetingKey) }}</p>

          <h1 class="truncate text-2xl font-bold tracking-tight text-highlighted">{{ name }}</h1>
        </div>
      </button>
    </div>

    <div
      class="space-y-4 rounded-b-[1.75rem] bg-linear-to-b from-default to-accented px-4 pt-4 pb-6 shadow-[0_4px_4px_-3px] shadow-(color:--ui-bg-inverted)/15 dark:to-muted dark:shadow-black/30"
    >
      <section
        data-dashboard-enter
        class="space-y-3 rounded-2xl bg-linear-to-br from-primary-500 to-primary-600 p-3 text-white inset-ring inset-ring-white/15"
      >
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h2 class="text-sm font-semibold">{{ $t("dashboard.your_balance") }}</h2>
            <p class="text-xs text-white/85">{{ monthLabel }}</p>
            <span v-if="monthClosed" class="rounded bg-white/15 px-1.5 py-0.5 text-xs">
              {{ $t("common.closed") }}
            </span>
          </div>

          <UButton
            :icon="balancesVisible ? 'i-lucide-eye' : 'i-lucide-eye-off'"
            :disabled="!overview"
            :aria-label="$t('dashboard.your_balance')"
            :aria-pressed="balancesVisible"
            color="neutral"
            variant="ghost"
            square
            class="size-11 shrink-0 justify-center rounded-full bg-white/10 text-white hover:bg-white/25 hover:text-white active:bg-white/25"
            @click="balancesVisible = !balancesVisible"
          />
        </div>

        <dl ref="balanceFigures" class="grid grid-cols-2 divide-x divide-white/25 px-1">
          <div
            v-for="position in balances"
            :key="position.currency"
            class="min-w-0 first:pe-3 last:ps-3"
          >
            <dt class="text-xs font-medium text-white/85">{{ position.currency }}</dt>
            <dd
              class="font-serif text-[1.75rem] leading-tight font-semibold wrap-anywhere tabular-nums"
            >
              {{
                balancesVisible && overview
                  ? balanceLabel(position.amount, position.currency)
                  : "•••••"
              }}
            </dd>
          </div>
        </dl>

        <div class="@container grid grid-cols-3 gap-1">
          <UButton
            v-for="action in balanceActions"
            :key="action.label"
            :icon="action.icon"
            :label="$t(action.label)"
            :disabled="!room"
            color="neutral"
            variant="ghost"
            size="sm"
            :ui="{
              base: 'min-h-11 min-w-0 justify-start px-1 text-white hover:bg-white/15 hover:text-white active:bg-white/20 @max-3xs:flex-col @max-3xs:justify-center @xs:text-sm',
              leadingIcon: '@xs:size-5',
            }"
            @click="action.onClick"
          />
        </div>
      </section>

      <section data-dashboard-enter class="grid grid-cols-3 gap-3">
        <UButton
          v-for="shortcut in roomShortcuts"
          :key="shortcut.label"
          :label="$t(shortcut.label)"
          :to="shortcut.to"
          color="neutral"
          variant="ghost"
          :ui="{
            base: 'min-h-21 min-w-0 flex-col justify-center gap-1 rounded-2xl bg-default bg-[radial-gradient(circle,var(--ui-border)_0.45px,transparent_0.65px)] bg-size-[3px_3px] px-1.5 py-2 text-center font-semibold text-toned hover:bg-muted active:bg-elevated motion-safe:transition motion-safe:active:scale-[0.97] dark:text-default dark:inset-ring dark:inset-ring-default',
            label: 'wrap-anywhere whitespace-normal',
          }"
          @click="shortcut.onClick"
        >
          <template #leading>
            <span
              class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary dark:bg-primary/10"
            >
              <UIcon :name="shortcut.icon" class="size-7" />
            </span>
          </template>
        </UButton>
      </section>

      <div
        class="no-scrollbar flex snap-x gap-2 overflow-x-auto border-t border-accented pt-3 pb-1"
      >
        <UTheme
          :props="{
            button: {
              color: 'neutral',
              variant: 'ghost',
              class:
                'min-h-11 shrink-0 snap-start rounded-full bg-default px-4 text-toned hover:bg-muted active:bg-elevated',
            },
          }"
        >
          <UButton
            icon="i-lucide-utensils"
            :label="$t('common.food_picker')"
            :disabled="!room"
            @click="openOverlay('foodPick')"
          />
          <UButton
            icon="i-lucide-calculator"
            :label="$t('dashboard.quick_split')"
            :disabled="!room"
            @click="openOverlay('quickSplit')"
          />
          <UButton
            icon="i-lucide-handshake"
            :label="$t('dashboard.settle_up')"
            :disabled="!room"
            @click="openOverlay('settleUp')"
          />
        </UTheme>
      </div>
    </div>

    <section data-dashboard-enter class="space-y-3 px-4 pt-6 pb-8">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-lg font-bold tracking-tight text-highlighted">
          {{ $t("dashboard.recent_activity") }}
        </h2>

        <UButton
          variant="link"
          color="neutral"
          size="sm"
          trailing-icon="i-lucide-chevron-right"
          :label="$t('dashboard.view_all')"
          class="min-h-11 shrink-0 px-0 text-toned hover:text-highlighted"
          @click="openOverlay('ledger')"
        />
      </div>

      <ul
        v-if="overviewStatus === 'pending' && !overview"
        class="divide-y divide-default rounded-xl border border-default bg-default"
      >
        <li v-for="index in 4" :key="index" class="flex items-center gap-3 px-3.5 py-3">
          <USkeleton class="size-10 shrink-0 rounded-lg" />

          <div class="min-w-0 flex-1 space-y-2">
            <USkeleton class="h-4 w-28 max-w-full" />
            <USkeleton class="h-3 w-36 max-w-full" />
          </div>

          <div class="space-y-2">
            <USkeleton class="ms-auto h-4 w-16" />
            <USkeleton class="ms-auto h-3 w-20" />
          </div>
        </li>
      </ul>

      <ul
        v-else-if="recentActivities.length"
        class="divide-y divide-default rounded-xl border border-default bg-default"
      >
        <li
          v-for="item in recentActivities"
          :key="item.id"
          class="flex items-center gap-3 px-3.5 py-3"
        >
          <div class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned">
            <UIcon :name="item.icon" class="size-5" />
          </div>

          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-highlighted">{{ item.title }}</p>

            <p class="truncate text-xs text-muted">
              {{ item.subtitle }}
              <template v-if="item.isDraft"> · {{ $t("common.draft") }}</template>
            </p>
          </div>

          <div class="shrink-0 text-right tabular-nums">
            <p class="text-sm font-semibold text-highlighted">{{ item.amount }}</p>

            <p
              v-if="item.impact"
              class="text-xs"
              :class="item.impact.positive ? 'text-success' : 'text-muted'"
            >
              {{ item.impact.text }}
            </p>
          </div>
        </li>
      </ul>

      <div
        v-else-if="overview"
        class="flex flex-col items-center gap-2 rounded-xl border border-default bg-default px-4 py-8 text-center"
      >
        <div class="grid size-10 place-items-center rounded-lg bg-elevated text-muted">
          <UIcon name="i-lucide-receipt-text" class="size-5" />
        </div>

        <div class="space-y-0.5">
          <p class="text-sm font-semibold text-highlighted">
            {{ $t("common.no_bills_this_month") }}
          </p>

          <p class="text-xs text-muted">
            {{ $t("dashboard.add_your_first_bill_to_start_tracking_together") }}
          </p>
        </div>
      </div>
    </section>

    <component
      v-if="dashboardOverlay"
      :is="dashboardOverlay.component"
      :key="dashboardOverlay.key"
      v-bind="dashboardOverlay.props"
    />
  </div>
</template>
