export function useRoomMembershipsRequest() {
  return useFetch("/api/rooms", {
    key: "room-memberships",
  });
}

export function useRoomMemberships() {
  const { data, status, refresh } = useRoomMembershipsRequest();

  const rooms = computed(() => (isSuccessResponse(data.value) ? data.value.data : []));

  const route = useRoute();
  const currentRoomId = computed(() =>
    typeof route.params.id === "string" ? route.params.id : null,
  );
  const currentRoom = computed(() => rooms.value.find((r) => r.id === currentRoomId.value) ?? null);
  const currentRole = computed(() => currentRoom.value?.role ?? null);

  return { rooms, currentRoom, currentRoomId, currentRole, status, refresh };
}
