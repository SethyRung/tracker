import {
  AccountSettings,
  Notifications,
  RoomBillForm,
  RoomCategories,
  RoomFoodPick,
  RoomLedger,
  RoomMembers,
  RoomQuickSplit,
  RoomReceive,
  RoomSend,
  RoomSettings,
  RoomSettleUp,
  RoomSummary,
} from "#components";
import type { Component, ComponentInstance } from "vue";
import type { Currency } from "#shared/types/money";
import type { DashboardOverlayName } from "#shared/utils/overlay-routing";
import { parseDashboardOverlay } from "#shared/utils/overlay-routing";

function createOverlay<OverlayComponent extends Component>(
  component: OverlayComponent,
  key: string,
  props: ComponentInstance<NoInfer<OverlayComponent>>["$props"],
) {
  return { component, key, props };
}

function getGreetingKey(hour: number) {
  if (hour < 12) {
    return "dashboard.good_morning";
  }
  if (hour < 17) {
    return "dashboard.good_afternoon";
  }
  return "dashboard.good_evening";
}

export function useRoomDashboard(roomId: Ref<string>) {
  const route = useRoute();
  const router = useRouter();
  const { locale } = useI18n();
  const { user } = useUserSession();
  const { currentRoom: room } = useRoomMemberships();

  const dashboardTimestamp = useState("room-home-time", () => now().toISOString());
  const dashboardDate = toDayJS(dashboardTimestamp.value).tz(PHNOM_PENH_TZ);
  const currentMonthKey = dashboardDate.format("YYYY-MM");
  const monthLabel = computed(() => dashboardDate.locale(locale.value).format("MMMM YYYY"));
  const greetingKey = getGreetingKey(dashboardDate.hour());

  const {
    data: overviewResponse,
    status: overviewStatus,
    refresh: refreshOverview,
  } = useLazyFetch(() => `/api/rooms/${roomId.value}/overview`, {
    query: { month: currentMonthKey },
  });

  const overview = computed(() =>
    isSuccessResponse(overviewResponse.value) ? overviewResponse.value.data : undefined,
  );
  const monthClosed = computed(() => overview.value?.snapshot.status === "closed");

  const viewerMembership = computed(
    () => overview.value?.members.find((item) => item.userId === user.value?.id) ?? null,
  );
  const viewerMembershipId = computed(() => viewerMembership.value?.id);

  const blockedCategoryIds = computed(() =>
    (overview.value?.entries ?? []).flatMap((entry) =>
      entry.categoryId ? [entry.categoryId] : [],
    ),
  );

  const mountedOverlay = ref<{ name: DashboardOverlayName; open: boolean } | null>(null);
  const categoryIdToEdit = ref<string | null>(null);
  const sendTarget = ref<{ membershipId: string; amountLabel?: string } | null>(null);
  const billPrefill = ref<{ currency: Currency; amountMinor: number } | null>(null);
  const sheetHistoryDepth = ref(0);
  const pendingPushCount = ref(0);
  const closeSyncTimer = ref<ReturnType<typeof setTimeout> | null>(null);

  function cancelCloseSyncTimer() {
    if (closeSyncTimer.value !== null) {
      clearTimeout(closeSyncTimer.value);
      closeSyncTimer.value = null;
    }
  }

  function clearTransientOverlayState(overlayName: DashboardOverlayName) {
    if (overlayName === "send") {
      sendTarget.value = null;
    } else if (overlayName === "addBill") {
      billPrefill.value = null;
    }
  }

  onBeforeRouteLeave(cancelCloseSyncTimer);
  onScopeDispose(cancelCloseSyncTimer);

  const {
    data: notificationsResponse,
    status: notificationsStatus,
    refresh: refreshNotifications,
  } = useLazyFetch("/api/notifications", { dedupe: "defer" });

  const notificationInbox = computed(() =>
    isSuccessResponse(notificationsResponse.value) ? notificationsResponse.value.data : undefined,
  );
  const unreadCount = computed(() => notificationInbox.value?.unreadCount ?? 0);

  const roomShortcuts = [
    { icon: "i-lucide-layout-grid", label: "rooms.all_rooms", to: "/rooms" },
    {
      icon: "i-lucide-tag",
      label: "common.categories",
      onClick: () => openOverlay("categories"),
    },
    {
      icon: "i-lucide-users",
      label: "common.members",
      onClick: () => openOverlay("members"),
    },
    {
      icon: "i-lucide-plus",
      label: "common.add_bill",
      onClick: () => openAddBill(),
    },
    {
      icon: "i-lucide-receipt-text",
      label: "common.ledger",
      onClick: () => openOverlay("ledger"),
    },
    {
      icon: "i-lucide-settings-2",
      label: "common.room_settings",
      onClick: () => openOverlay("settings"),
    },
  ];

  const balanceActions = [
    {
      icon: "i-lucide-arrow-up-right",
      label: "dashboard.send",
      onClick: () => openSend(),
    },
    {
      icon: "i-lucide-arrow-down-left",
      label: "dashboard.receive",
      onClick: () => openOverlay("receive"),
    },
    {
      icon: "i-lucide-chart-no-axes-column",
      label: "common.summary",
      onClick: () => openOverlay("summary"),
    },
  ];

  function openOverlay(overlayName: DashboardOverlayName) {
    cancelCloseSyncTimer();
    mountedOverlay.value = { name: overlayName, open: true };
    if (overlayName === "notifications") {
      void refreshNotifications();
    }
    if (import.meta.client && parseDashboardOverlay(route.query.sheet) !== overlayName) {
      sheetHistoryDepth.value += 1;
      pendingPushCount.value += 1;
      void router.push({ query: { ...route.query, sheet: overlayName } }).then((failure) => {
        if (failure) {
          pendingPushCount.value = Math.max(0, pendingPushCount.value - 1);
          sheetHistoryDepth.value = Math.max(0, sheetHistoryDepth.value - 1);
        }
      });
    }
  }

  function openCategoryTemplate(categoryId: string | null) {
    categoryIdToEdit.value = categoryId;
    openOverlay("categories");
  }

  function openSend(target?: { membershipId: string; amountLabel?: string }) {
    sendTarget.value = target ?? null;
    openOverlay("send");
  }

  function openAddBill(prefill?: { currency: Currency; amountMinor: number }) {
    billPrefill.value = prefill ?? null;
    openOverlay("addBill");
  }

  function setOverlayOpen(overlayName: DashboardOverlayName, isOpen: boolean) {
    if (isOpen) {
      openOverlay(overlayName);
    } else if (mountedOverlay.value?.name === overlayName) {
      // Keep the component mounted while its close transition runs.
      mountedOverlay.value.open = false;
      clearTransientOverlayState(overlayName);
      if (import.meta.client && parseDashboardOverlay(route.query.sheet) === overlayName) {
        cancelCloseSyncTimer();
        closeSyncTimer.value = setTimeout(() => {
          closeSyncTimer.value = null;
          if (
            mountedOverlay.value?.open ||
            parseDashboardOverlay(route.query.sheet) !== overlayName
          ) {
            return;
          }
          if (sheetHistoryDepth.value > 0) {
            router.back();
          } else {
            const { sheet: _sheet, ...rest } = route.query;
            void router.replace({ query: rest });
          }
        }, 0);
      }
    }
  }

  watch(
    () => parseDashboardOverlay(route.query.sheet),
    (newOverlay, oldOverlay) => {
      if (pendingPushCount.value > 0) {
        pendingPushCount.value -= 1;
      } else if (oldOverlay && sheetHistoryDepth.value > 0) {
        sheetHistoryDepth.value = Math.max(0, sheetHistoryDepth.value - 1);
      }

      if (newOverlay) {
        cancelCloseSyncTimer();
        if (mountedOverlay.value?.name !== newOverlay || !mountedOverlay.value.open) {
          mountedOverlay.value = { name: newOverlay, open: true };
          if (newOverlay === "notifications") {
            void refreshNotifications();
          }
        }
        return;
      }

      if (mountedOverlay.value?.open) {
        const prevName = mountedOverlay.value.name;
        mountedOverlay.value.open = false;
        clearTransientOverlayState(prevName);
      }
    },
    { immediate: true },
  );

  function overlayBindings(overlayName: DashboardOverlayName) {
    return {
      open: mountedOverlay.value?.name === overlayName && mountedOverlay.value.open,
      "onUpdate:open": (isOpen) => setOverlayOpen(overlayName, isOpen),
    } satisfies {
      open: boolean;
      "onUpdate:open": (open: boolean) => void;
    };
  }

  const dashboardOverlay = computed(() => {
    const overlayName = mountedOverlay.value?.name;
    if (!overlayName) {
      return;
    }

    const currentRoomId = roomId.value;
    const currentRoom = room.value;
    const roomOverview = overview.value;
    const onRefresh = refreshOverview;

    switch (overlayName) {
      case "send":
        return createOverlay(RoomSend, `khqr-send-${currentRoomId}`, {
          ...overlayBindings("send"),
          roomId: currentRoomId,
          roomName: currentRoom?.name,
          initialMemberId: sendTarget.value?.membershipId,
          transferAmount: sendTarget.value?.amountLabel,
        });
      case "receive":
        return createOverlay(RoomReceive, `khqr-receive-${currentRoomId}`, {
          ...overlayBindings("receive"),
          roomId: currentRoomId,
        });
      case "categories":
        return createOverlay(RoomCategories, `categories-${currentRoomId}`, {
          ...overlayBindings("categories"),
          roomId: currentRoomId,
          monthLabel: monthLabel.value,
          entries: roomOverview?.entries,
          members: roomOverview?.members,
          isAdmin: canAdministerRoom(currentRoom?.role),
          editCategoryId: categoryIdToEdit.value,
          "onUpdate:editCategoryId": (categoryId: string | null) => {
            categoryIdToEdit.value = categoryId;
          },
          onRefresh,
        });
      case "account":
        return createOverlay(AccountSettings, "account", {
          ...overlayBindings("account"),
          onRefresh,
        });
      case "notifications":
        return createOverlay(Notifications, "notifications", {
          ...overlayBindings("notifications"),
          roomId: currentRoomId,
          inbox: notificationInbox.value,
          status: notificationsStatus.value,
          onUpdated: () => refreshNotifications({ dedupe: "cancel" }),
        });
      case "members":
      case "ledger":
      case "addBill":
      case "summary":
      case "settings":
      case "foodPick":
      case "quickSplit":
      case "settleUp":
        if (!currentRoom) {
          return;
        }
        break;
    }

    switch (overlayName) {
      case "members":
        return createOverlay(RoomMembers, `members-${currentRoomId}`, {
          ...overlayBindings("members"),
          room: currentRoom,
          monthLabel: monthLabel.value,
          settlement: roomOverview?.settlement,
          onRefresh,
        });
      case "ledger":
        return createOverlay(RoomLedger, `ledger-${currentRoomId}`, {
          ...overlayBindings("ledger"),
          room: currentRoom,
          onRefresh,
          onEditTemplate: openCategoryTemplate,
        });
      case "addBill":
        return createOverlay(RoomBillForm, `add-bill-${currentRoomId}`, {
          ...overlayBindings("addBill"),
          roomId: currentRoomId,
          members: roomOverview?.members ?? [],
          categories: roomOverview?.categories ?? [],
          blockedCategoryIds: blockedCategoryIds.value,
          blockedCategoryMonth: currentMonthKey,
          prefill: billPrefill.value,
          loading: overviewStatus.value === "idle" || overviewStatus.value === "pending",
          loadError:
            overviewStatus.value === "error" ||
            (overviewStatus.value === "success" && !roomOverview),
          monthClosed: monthClosed.value,
          onRefresh,
          onRetryLoad: async () => {
            if (roomId.value === currentRoomId) {
              void refreshOverview();
              await nextTick();
              openOverlay("addBill");
            }
          },
        });
      case "summary":
        return createOverlay(RoomSummary, `summary-${currentRoomId}`, {
          ...overlayBindings("summary"),
          room: currentRoom,
          onRefresh,
          onOpenSend: openSend,
        });
      case "settings":
        return createOverlay(RoomSettings, `settings-${currentRoomId}`, {
          ...overlayBindings("settings"),
          room: currentRoom,
          membership: viewerMembership.value,
          onRefresh,
          onManageMembers: () => openOverlay("members"),
        });
      case "foodPick":
        return createOverlay(RoomFoodPick, `food-pick-${currentRoomId}`, {
          ...overlayBindings("foodPick"),
          roomId: currentRoomId,
          isAdmin: canAdministerRoom(currentRoom.role),
        });
      case "quickSplit":
        return createOverlay(RoomQuickSplit, `quick-split-${currentRoomId}`, {
          ...overlayBindings("quickSplit"),
          room: currentRoom,
          memberCount: roomOverview?.members.length ?? 2,
          monthClosed: monthClosed.value,
          onLogBill: openAddBill,
        });
      case "settleUp":
        return createOverlay(RoomSettleUp, `settle-up-${currentRoomId}`, {
          ...overlayBindings("settleUp"),
          room: currentRoom,
          monthLabel: monthLabel.value,
          monthClosed: monthClosed.value,
          viewerMembershipId: viewerMembershipId.value,
          overview: roomOverview,
          loading: overviewStatus.value === "idle" || overviewStatus.value === "pending",
          onRefresh,
          onOpenSend: openSend,
          onOpenReceive: () => openOverlay("receive"),
        });
    }
  });

  return {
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
  };
}
