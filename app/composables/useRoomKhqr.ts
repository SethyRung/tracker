export function useRoomKhqrMembers(roomId: string, open: Ref<boolean>) {
  const { data, status, refresh } = useFetch(() => `/api/rooms/${roomId}/members`, {
    key: `room-khqr-members-${roomId}`,
    immediate: false,
    watch: false,
  });
  const members = computed(() => (isSuccessResponse(data.value) ? data.value.data : undefined));

  watchImmediate(open, (isOpen) => {
    if (isOpen) {
      void refresh();
    }
  });

  return { members, status, refresh };
}

export function useRoomKhqrImage(imagePath: Ref<string | undefined>) {
  const saved = shallowRef<Blob>();
  const loadStatus = ref<"idle" | "loading" | "ready" | "error">("idle");
  const reloadImage = ref(0);

  watchImmediate([imagePath, reloadImage], async ([path], _, onCleanup) => {
    saved.value = undefined;
    loadStatus.value = path ? "loading" : "idle";
    if (!path) {
      return;
    }

    const controller = new AbortController();
    onCleanup(() => controller.abort());
    try {
      const response = await fetch(path, { signal: controller.signal });
      if (!response.ok) {
        throw new Error();
      }
      const image = response.status === 204 ? undefined : await response.blob();
      if (controller.signal.aborted) {
        return;
      }
      saved.value = image;
      loadStatus.value = "ready";
    } catch {
      if (!controller.signal.aborted) {
        loadStatus.value = "error";
      }
    }
  });

  return { saved, savedUrl: useObjectUrl(saved), loadStatus, reloadImage };
}
