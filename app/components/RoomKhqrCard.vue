<script setup lang="ts">
defineProps<{
  loading?: boolean;
  name?: string;
  subtitle?: string;
  avatar?: { src?: string; text?: string };
  badge?: string;
  badgeColor?: "neutral" | "warning" | "primary";
  imageUrl?: string;
}>();
</script>

<template>
  <div class="w-full overflow-hidden rounded-2xl border border-default bg-default dark:bg-elevated">
    <template v-if="loading">
      <div class="flex items-center gap-3 border-b border-default px-4 py-3">
        <USkeleton class="size-9 shrink-0 rounded-full" />
        <div class="min-w-0 flex-1 space-y-1.5">
          <USkeleton class="h-4 w-28 max-w-full" />
          <USkeleton class="h-3 w-20 max-w-full" />
        </div>
      </div>

      <div class="p-4">
        <USkeleton class="aspect-square w-full rounded-xl" />
      </div>
    </template>

    <template v-else>
      <div class="flex items-center gap-3 border-b border-default px-4 py-3">
        <UAvatar :src="avatar?.src" :text="avatar?.text" size="sm" class="shrink-0" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold text-highlighted">{{ name }}</p>
          <p v-if="subtitle" class="truncate text-xs text-muted">{{ subtitle }}</p>
        </div>
        <UBadge
          v-if="badge"
          :color="badgeColor ?? 'neutral'"
          variant="soft"
          size="sm"
          :label="badge"
          class="ms-auto shrink-0 tabular-nums"
        />
      </div>

      <div v-if="imageUrl" class="bg-default dark:m-2 dark:rounded-xl">
        <img
          :src="imageUrl"
          alt="KHQR"
          class="mx-auto block max-h-[56dvh] w-full max-w-full bg-white object-contain dark:w-auto"
        />
      </div>
      <div v-else class="px-5 py-6">
        <slot />
      </div>
    </template>
  </div>
</template>
