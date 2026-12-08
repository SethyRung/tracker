<script setup lang="ts">
const props = defineProps<{ role: string | null }>();

const badge = computed(() => {
  if (props.role === null) {
    return { label: "members.not_joined", icon: "i-lucide-clock", color: "neutral" } as const;
  }
  if (props.role === "admin") {
    return { label: "rooms.admin", icon: "i-lucide-shield-check", color: "primary" } as const;
  }
  return { label: "common.member", icon: "i-lucide-user-round", color: "neutral" } as const;
});
</script>

<template>
  <UBadge
    :label="$t(badge.label)"
    :icon="badge.icon"
    :color="badge.color"
    :variant="role === null ? 'outline' : 'subtle'"
    class="max-w-full"
    :ui="{ label: 'wrap-anywhere whitespace-normal' }"
  />
</template>
