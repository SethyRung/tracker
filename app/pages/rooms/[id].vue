<script setup lang="ts">
import { gsap } from "gsap";

useHead({ title: "Home · Tracker" });

definePageMeta({
  layout: "room",
});

const route = useRoute();
const { t, locale, setLocale } = useI18n();
const { user } = useUserSession();
const { rooms } = useRoomMemberships();

const roomId = computed(() => String(route.params.id));
const room = computed(() => rooms.value.find((item) => item.id === roomId.value));
const name = computed(() => user.value?.name?.trim() || t("common.account"));

const roomScroll = useTemplateRef("roomScroll");
const toolbar = useTemplateRef("toolbar");
const profileRow = useTemplateRef("profileRow");
const profileAvatar = useTemplateRef("profileAvatar");
const profileGreeting = useTemplateRef("profileGreeting");
let profileMotion: ReturnType<typeof gsap.matchMedia> | undefined;

onMounted(() => {
  const scroller = roomScroll.value;
  const bar = toolbar.value;
  const row = profileRow.value;
  const avatar = profileAvatar.value;
  const greeting = profileGreeting.value;
  if (!scroller || !bar || !row || !avatar || !greeting) return;

  profileMotion = gsap.matchMedia();
  profileMotion.add("(prefers-reduced-motion: no-preference)", () => {
    const distance = bar.offsetHeight - Number.parseFloat(getComputedStyle(row).top);
    const collapse = gsap
      .timeline({ paused: true, defaults: { ease: "none" } })
      .to(avatar, { scale: 2 / 3, duration: 1 }, 0)
      .to(greeting, { autoAlpha: 0, x: -8, duration: 0.6 }, 0);

    const syncProfile = () => {
      collapse.progress(gsap.utils.clamp(0, 1, scroller.scrollTop / distance));
    };
    syncProfile();
    scroller.addEventListener("scroll", syncProfile, { passive: true });
    return () => scroller.removeEventListener("scroll", syncProfile);
  });
});

onUnmounted(() => profileMotion?.revert());

const currentTime = useState("room-home-time", () => now().toISOString());
const currentDate = toDayJS(currentTime.value).tz(PHNOM_PENH_TZ);
const currentMonth = currentDate.format("YYYY-MM");
const monthLabel = computed(() => currentDate.locale(locale.value).format("MMMM YYYY"));
const greeting = getGreetingKey(currentDate.hour());

const {
  data,
  status,
  refresh: refreshOverview,
} = useLazyFetch(() => `/api/rooms/${roomId.value}/overview`, {
  query: { month: currentMonth },
});

const overview = computed(() => (isSuccessResponse(data.value) ? data.value.data : undefined));
const monthClosed = computed(() => overview.value?.snapshot.status === "closed");
const balancesVisible = ref(false);
const categoriesOpen = ref(false);
const membersOpen = ref(false);
const ledgerOpen = ref(false);
const summaryOpen = ref(false);
const settingsOpen = ref(false);
const accountOpen = ref(false);
const addBillOpen = ref(false);
const editCategoryId = ref<string | null>(null);

const blockedCategoryIds = computed(() =>
  (overview.value?.entries ?? []).flatMap((entry) => (entry.categoryId ? [entry.categoryId] : [])),
);

const roomShortcuts = [
  { icon: "i-lucide-house", label: "rooms.all_rooms", to: "/rooms" },
  {
    icon: "i-lucide-tag",
    label: "common.categories",
    onClick: () => {
      categoriesOpen.value = true;
    },
  },
  {
    icon: "i-lucide-users",
    label: "common.members",
    onClick: () => {
      membersOpen.value = true;
    },
  },
  {
    icon: "i-lucide-receipt-text",
    label: "common.ledger",
    onClick: () => {
      ledgerOpen.value = true;
    },
  },
  {
    icon: "i-lucide-plus",
    label: "common.add_bill",
    onClick: () => {
      addBillOpen.value = true;
    },
  },
  {
    icon: "i-lucide-calendar-days",
    label: "common.summary",
    onClick: () => {
      summaryOpen.value = true;
    },
  },
];

const shortcutButtonUi = {
  base: "h-20 flex-col justify-center gap-1.5 rounded-xl bg-white bg-[radial-gradient(circle,#e0dee0_0.45px,transparent_0.65px)] bg-size-[2.5px_2.5px] p-1 font-semibold text-toned shadow-sm hover:bg-muted",
  label: "wrap-anywhere whitespace-normal",
  leadingIcon: "size-8",
};

const currentMembership = computed(
  () => overview.value?.members.find((item) => item.userId === user.value?.id) ?? null,
);
const currentMembershipId = computed(() => currentMembership.value?.id);

const balances = computed(() => {
  if (!overview.value) return [];

  const { settlement } = overview.value;
  return [settlement.usd, settlement.khr].map((plan) => ({
    currency: plan.currency,
    amount:
      plan.members.find((item) => item.membershipId === currentMembershipId.value)?.balance ?? 0,
  }));
});

const recentActivities = computed(() => {
  const result = overview.value;
  if (!result) return [];

  const categories = new Map(result.categories.map((item) => [item.id, item.name]));
  const members = new Map(result.members.map((item) => [item.id, item]));
  const settlementMembers = result.members.map((item) => ({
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
      (entry.categoryId && categories.get(entry.categoryId)) || t("dashboard.uncategorized");
    const payer = members.get(entry.paidByMembershipId);
    const payerName = payer?.nickname || payer?.userName || t("common.former_roommate");
    const date = toDayJS(entry.date).tz(PHNOM_PENH_TZ).locale(locale.value).format("MMM D");

    const userBalance = currentMembershipId.value
      ? settle([entry], settlementMembers).balances.find(
          (item) => item.membershipId === currentMembershipId.value,
        )
      : undefined;

    let impact: { text: string; positive: boolean } | null = null;
    if (userBalance && userBalance.net > 0) {
      impact = { text: `+ ${formatCurrency(userBalance.net, entry.currency)}`, positive: true };
    } else if (userBalance && userBalance.owed > 0) {
      impact = {
        text: `${t("dashboard.your_share")} ${formatCurrency(userBalance.owed, entry.currency)}`,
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

function switchLanguage() {
  setLocale(locale.value === "km" ? "en" : "km");
}

function getGreetingKey(hour: number) {
  if (hour < 12) return "dashboard.good_morning";
  if (hour < 17) return "dashboard.good_afternoon";
  return "dashboard.good_evening";
}

function formatCurrency(amount: number, currency: Currency) {
  const formatted = formatMoney({ amount_minor: Math.abs(amount), currency }).replace(/\.00$/, "");
  return `${formatted[0]} ${formatted.slice(1)}`;
}

function openCategoryTemplate(categoryId: string | null) {
  ledgerOpen.value = false;
  editCategoryId.value = categoryId;
  categoriesOpen.value = true;
}

function openMembersFromSettings() {
  settingsOpen.value = false;
  membersOpen.value = true;
}

function balanceLabel(amount: number, currency: Currency) {
  const sign = amount > 0 ? "+ " : amount < 0 ? "- " : "";
  return `${sign}${formatCurrency(amount, currency)}`;
}
</script>

<template>
  <div ref="roomScroll" class="relative h-screen overflow-y-auto">
    <div ref="toolbar" class="sticky top-0 z-10 flex h-16 items-center justify-end bg-default px-4">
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
        <UButton icon="i-lucide-languages" @click="switchLanguage" />

        <UButton v-if="room" icon="i-lucide-settings" @click="settingsOpen = true" />
      </UTheme>
    </div>

    <div
      ref="profileRow"
      class="pointer-events-none sticky top-2 z-20 px-4 pe-24 motion-reduce:static"
    >
      <button
        type="button"
        class="flex h-12 w-fit max-w-full items-center gap-3 rounded-lg text-start"
        @click="accountOpen = true"
      >
        <span class="pointer-events-auto flex size-12 shrink-0 items-center">
          <span ref="profileAvatar" class="flex origin-left">
            <UAvatar
              icon="i-lucide-user-round"
              :src="user?.image || undefined"
              size="3xl"
              class="size-12"
            />
          </span>
        </span>

        <div ref="profileGreeting" class="pointer-events-auto min-w-0">
          <p class="text-sm text-muted">{{ $t(greeting) }}</p>

          <h1 class="truncate text-xl font-semibold">{{ name }}</h1>
        </div>
      </button>
    </div>

    <div
      class="space-y-5 rounded-b-3xl bg-linear-to-b from-white to-elevated px-4 pt-5 pb-10 drop-shadow-lg backdrop-blur-lg"
    >
      <section class="space-y-3 rounded-xl bg-primary p-4 text-inverted">
        <div v-if="overview" class="flex items-start gap-1">
          <div class="flex-1 space-y-3">
            <div v-for="position in balances" :key="position.currency" class="min-w-0">
              <p class="font-serif text-2xl">
                {{ balancesVisible ? balanceLabel(position.amount, position.currency) : "•••••" }}
              </p>
            </div>
          </div>

          <UButton
            :icon="balancesVisible ? 'i-lucide-eye-off' : 'i-lucide-eye'"
            @click="balancesVisible = !balancesVisible"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <h2 class="rounded bg-white px-1.5 py-px text-xs leading-4 text-muted">
            {{ $t("dashboard.your_balance") }}
          </h2>

          <p class="text-sm">{{ monthLabel }}</p>

          <span v-if="monthClosed" class="text-xs">{{ $t("common.closed") }}</span>
        </div>
      </section>

      <section class="grid grid-cols-3 gap-3">
        <UButton
          v-for="shortcut in roomShortcuts"
          :key="shortcut.label"
          :icon="shortcut.icon"
          :label="$t(shortcut.label)"
          :to="shortcut.to"
          color="neutral"
          variant="ghost"
          :ui="shortcutButtonUi"
          @click="shortcut.onClick"
        />
      </section>
    </div>

    <section class="space-y-3 px-4 pt-6 pb-8">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-highlighted">
          {{ $t("dashboard.recent_activity") }}
        </h2>

        <UButton
          variant="link"
          color="neutral"
          size="sm"
          trailing-icon="i-lucide-chevron-right"
          :label="$t('dashboard.view_all')"
          class="p-0 text-muted hover:text-highlighted"
          @click="ledgerOpen = true"
        />
      </div>

      <ul
        v-if="status === 'pending' && !overview"
        class="divide-y divide-default rounded-xl border border-default bg-default"
      >
        <li v-for="index in 4" :key="index" class="flex items-center gap-3 px-3.5 py-3">
          <USkeleton class="size-10 shrink-0 rounded-lg" />

          <div class="flex-1 space-y-2">
            <USkeleton class="h-4 w-28" />
            <USkeleton class="h-3 w-36" />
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

    <RoomCategories
      :key="roomId"
      v-model:open="categoriesOpen"
      v-model:edit-category-id="editCategoryId"
      :room-id="roomId"
      :month-label="monthLabel"
      :entries="overview?.entries"
      :members="overview?.members"
      :is-admin="room?.role === 'admin'"
      @refresh="refreshOverview()"
    />

    <RoomMembers
      v-if="room"
      :key="roomId"
      v-model:open="membersOpen"
      :room="room"
      :month-label="monthLabel"
      :settlement="overview?.settlement"
      @refresh="refreshOverview()"
    />

    <RoomLedger
      v-if="room"
      :key="roomId"
      v-model:open="ledgerOpen"
      :room="room"
      @refresh="refreshOverview()"
      @edit-template="openCategoryTemplate"
    />

    <RoomBillForm
      v-if="room"
      :key="`add-bill-${roomId}`"
      v-model:open="addBillOpen"
      :room-id="roomId"
      :members="overview?.members ?? []"
      :categories="overview?.categories ?? []"
      :blocked-category-ids="blockedCategoryIds"
      :blocked-category-month="currentMonth"
      :loading="status === 'idle' || status === 'pending'"
      :load-error="status === 'error' || (status === 'success' && !overview)"
      :month-closed="monthClosed"
      @refresh="refreshOverview()"
    />

    <RoomSummary
      v-if="room"
      :key="roomId"
      v-model:open="summaryOpen"
      :room="room"
      @refresh="refreshOverview()"
    />

    <RoomSettings
      v-if="room"
      :key="roomId"
      v-model:open="settingsOpen"
      :room="room"
      :membership="currentMembership"
      @refresh="refreshOverview()"
      @manage-members="openMembersFromSettings"
    />

    <AccountSettings v-model:open="accountOpen" @refresh="refreshOverview()" />
  </div>
</template>
