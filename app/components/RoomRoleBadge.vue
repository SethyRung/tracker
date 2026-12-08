<script setup lang="ts">
const props = defineProps<{ role: RoomRole | null }>();

const badges = {
  owner: { icon: "i-lucide-crown", color: "primary" },
  admin: { icon: "i-lucide-shield-check", color: "info" },
  member: { icon: "i-lucide-user-round", color: "neutral" },
} as const;
const notJoined = { icon: "i-lucide-clock", color: "neutral" } as const;
const badge = computed(() => (props.role === null ? notJoined : badges[props.role]));
</script>

<template>
  <UBadge
    :label="$t(roomRoleLabel(role))"
    :icon="badge.icon"
    :color="badge.color"
    :variant="role === null ? 'outline' : 'subtle'"
    class="max-w-full"
    :ui="{ label: 'wrap-anywhere whitespace-normal' }"
  />
</template>
