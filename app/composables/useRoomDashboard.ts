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

  const {
    data: notificationsResponse,
    status: notificationsStatus,
    refresh: refreshNotifications,
  } = useLazyFetch("/api/notifications", { dedupe: "defer" });

  const notificationInbox = computed(() =>
    isSuccessResponse(notificationsResponse.value) ? notificationsResponse.value.data : undefined,
  );
  const unreadCount = computed(() => notificationInbox.value?.unreadCount ?? 0);

  return {
    room,
    currentMonthKey,
    monthLabel,
    greetingKey,
    overview,
    overviewStatus,
    refreshOverview,
    monthClosed,
    viewerMembership,
    viewerMembershipId,
    blockedCategoryIds,
    notificationInbox,
    notificationsStatus,
    refreshNotifications,
    unreadCount,
  };
}
