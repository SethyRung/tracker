<script setup lang="ts">
import type { NotificationInbox } from "#shared/types/notification";

const props = defineProps<{
  roomId: string;
  inbox: NotificationInbox | undefined;
  status: "idle" | "pending" | "success" | "error";
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ updated: [] }>();

const { t, locale } = useI18n();

type NotificationTab = "all" | "bills" | "requests";

const activeTab = ref<NotificationTab>("all");

const tabs = computed<Array<{ value: NotificationTab; label: string }>>(() => [
  { value: "all", label: t("notifications.tab_all") },
  { value: "bills", label: t("notifications.tab_bills") },
  { value: "requests", label: t("notifications.tab_requests") },
]);

const items = computed(() => props.inbox?.notifications ?? []);
const loadFailed = computed(
  () => props.status === "error" || (props.status === "success" && !props.inbox),
);

const filteredItems = computed(() => {
  switch (activeTab.value) {
    case "bills":
      return items.value.filter(
        (item) => item.type === "bill_published" || item.type === "bill_cleared",
      );
    case "requests":
      return items.value.filter(
        (item) =>
          item.type === "undo_requested" ||
          item.type === "undo_approved" ||
          item.type === "undo_declined",
      );
    default:
      return items.value;
  }
});

const groupedItems = computed(() => {
  const todayZoned = toDayJS(now().toISOString()).tz(PHNOM_PENH_TZ).startOf("day");
  const todayKey = todayZoned.format("YYYY-MM-DD");
  const yesterdayKey = todayZoned.subtract(1, "day").format("YYYY-MM-DD");

  const groups: Array<{
    key: string;
    label: string;
    items: typeof filteredItems.value;
  }> = [];
  const byKey = new Map<string, (typeof groups)[number]>();

  for (const item of filteredItems.value) {
    const zoned = toDayJS(item.createdAt).tz(PHNOM_PENH_TZ);
    const dayKey = zoned.format("YYYY-MM-DD");
    let group = byKey.get(dayKey);
    if (!group) {
      let label: string;
      if (dayKey === todayKey) {
        label = t("notifications.today");
      } else if (dayKey === yesterdayKey) {
        label = t("notifications.yesterday");
      } else {
        label = zoned.locale(locale.value).format("DD MMM YYYY");
      }
      group = { key: dayKey, label, items: [] };
      byKey.set(dayKey, group);
      groups.push(group);
    }
    group.items.push(item);
  }

  return groups;
});

function typeIcon(type: string) {
  switch (type) {
    case "bill_cleared":
      return "i-lucide-check-circle-2";
    case "undo_requested":
      return "i-lucide-rotate-ccw";
    case "undo_approved":
      return "i-lucide-check";
    case "undo_declined":
      return "i-lucide-x";
    default:
      return "i-lucide-receipt-text";
  }
}

function typeBadgeClass(type: string) {
  switch (type) {
    case "bill_cleared":
    case "undo_approved":
      return "bg-success/15 text-success";
    case "undo_requested":
      return "bg-warning/15 text-warning";
    case "undo_declined":
      return "bg-error/15 text-error";
    default:
      return "bg-primary/15 text-primary";
  }
}

function formatTime(iso: string) {
  return toDayJS(iso).tz(PHNOM_PENH_TZ).locale(locale.value).format("h:mm A");
}

async function openNotification(item: (typeof items.value)[number]) {
  if (!item.readAt) {
    try {
      await $fetch("/api/notifications/read", {
        method: "POST",
        body: { action: "one", id: item.id },
      });
      emit("updated");
    } catch {
      // Navigation should still proceed even if read sync fails.
    }
  }

  if (item.roomId && item.roomId !== props.roomId) {
    open.value = false;
    await navigateTo(`/rooms/${item.roomId}`);
  }
}
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="$t('notifications.title')"
    :ui="{
      content: 'h-[min(50dvh,32rem)]',
      container: 'mx-auto min-h-0 max-w-xl flex-1 overscroll-contain',
      title: 'text-2xl leading-snug font-bold',
      body: 'flex flex-col gap-4',
    }"
  >
    <template #body>
      <UTabs
        v-model="activeTab"
        :items="tabs"
        :content="false"
        :ui="{
          list: 'rounded-full bg-default p-1 shadow-xs ring-1 ring-default/60',
          indicator: 'rounded-full',
          trigger: 'rounded-full',
        }"
      />

      <UAlert
        v-if="loadFailed"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :description="$t('notifications.load_failed')"
      />

      <div v-else-if="status === 'pending' && !inbox" class="space-y-2.5">
        <div
          v-for="index in 4"
          :key="index"
          class="flex items-start gap-3 rounded-2xl bg-default p-3.5 shadow-xs ring-1 ring-default/60"
        >
          <USkeleton class="size-10 shrink-0 rounded-full" />
          <div class="min-w-0 flex-1 space-y-2">
            <USkeleton class="h-4 w-32 max-w-full" />
            <USkeleton class="h-3.5 w-52 max-w-full" />
          </div>
        </div>
      </div>

      <div v-else-if="groupedItems.length" class="space-y-4">
        <section v-for="group in groupedItems" :key="group.key" class="space-y-2">
          <h3 class="px-1 text-xs font-bold tracking-wide text-toned uppercase">
            {{ group.label }}
          </h3>

          <div class="space-y-2">
            <button
              v-for="item in group.items"
              :key="item.id"
              type="button"
              class="flex w-full items-start gap-3 rounded-2xl bg-default p-3.5 text-start shadow-xs ring-1 ring-default/60 transition-colors hover:bg-muted/40"
              @click="openNotification(item)"
            >
              <span
                class="grid size-10 shrink-0 place-items-center rounded-full"
                :class="typeBadgeClass(item.type)"
              >
                <UIcon :name="typeIcon(item.type)" class="size-5" />
              </span>

              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span class="truncate text-sm font-bold text-highlighted">
                      {{ item.roomName || item.title }}
                    </span>
                    <span v-if="!item.readAt" class="size-2 shrink-0 rounded-full bg-primary" />
                  </div>
                  <span class="shrink-0 text-xs text-muted">
                    {{ formatTime(item.createdAt) }}
                  </span>
                </div>
                <p class="text-sm leading-snug text-toned">
                  {{
                    locale === "km"
                      ? (item.bodyKm ?? $t(`notifications.event_titles.${item.type}`))
                      : item.body
                  }}
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>

      <div v-else class="flex flex-1 flex-col items-center justify-center px-6 py-6 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-muted text-muted">
          <UIcon name="i-lucide-bell" class="size-8" />
        </span>
        <p class="mt-4 text-lg font-semibold text-highlighted">
          {{ $t("notifications.empty_title") }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ $t("notifications.empty_description") }}
        </p>
      </div>
    </template>
  </UDrawer>
</template>
