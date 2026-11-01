<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

const { t } = useI18n();

const { rooms, currentRoom, currentRoomId } = useRoomMemberships();

const lastRoomId = useLastRoomId();
const createOpen = ref(false);

const otherRooms = computed(() => rooms.value.filter((r) => r.id !== currentRoomId.value));

const items = computed<DropdownMenuItem[]>(() => {
  const list: DropdownMenuItem[] = [];
  if (otherRooms.value.length > 0) {
    list.push({ label: t("rooms.switch_room"), type: "label" });
    for (const r of otherRooms.value) {
      list.push({
        label: r.name,
        icon: r.role === "admin" ? "i-lucide-shield" : "i-lucide-users",
        to: `/rooms/${r.id}/dashboard`,
        onSelect: () => {
          lastRoomId.value = r.id;
        },
      });
    }
    list.push({ type: "separator" });
  }
  list.push({ label: t("rooms.all_rooms"), icon: "i-lucide-layout-grid", to: "/rooms" });
  if (currentRoom.value?.role === "admin" && currentRoomId.value) {
    list.push({
      label: t("rooms.room_settings_2"),
      icon: "i-lucide-settings",
      to: `/rooms/${currentRoomId.value}/settings`,
    });
    list.push({ type: "separator" });
  }
  list.push({
    label: t("rooms.create_new_room"),
    icon: "i-lucide-plus",
    onSelect: () => {
      nextTick(() => {
        createOpen.value = true;
      });
    },
  });
  list.push({ label: t("rooms.join_with_invite_code"), icon: "i-lucide-ticket", to: "/rooms" });
  return list;
});
</script>

<template>
  <UDropdownMenu v-if="currentRoomId" :items="items" :content="{ align: 'end', sideOffset: 8 }">
    <UButton
      :label="currentRoom?.name ?? 'Room'"
      class="max-w-full min-w-0"
      :ui="{ label: 'truncate' }"
      icon="i-lucide-house"
      trailing-icon="i-lucide-chevron-down"
      color="neutral"
      variant="ghost"
    />
  </UDropdownMenu>

  <CreateRoomForm v-model:open="createOpen" />
</template>
