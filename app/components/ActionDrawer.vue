<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

const open = defineModel<boolean>("open", { default: false });
useOverlayBack(open);

defineProps<{
  title?: string;
  description?: string;
  items: Array<DropdownMenuItem>;
}>();

const emit = defineEmits<{
  leave: [];
}>();

let pending: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const run = pending;
  pending = null;
  emit("leave");
  run?.();
}

function select(item: DropdownMenuItem) {
  const run = item.onSelect;
  pending = run ? () => run(new Event("select")) : null;
  open.value = false;
  timer = setTimeout(flush, 700);
}

onBeforeUnmount(() => {
  pending = null;
  if (timer) {
    clearTimeout(timer);
  }
});
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="title"
    :description="description"
    :ui="{
      container: 'mx-auto max-w-xl',
      title: 'truncate',
      description: 'truncate',
    }"
    @after:leave="flush"
  >
    <template #body>
      <div v-if="items.length" class="divide-y divide-default border-t border-default">
        <button
          v-for="item in items"
          :key="item.label"
          type="button"
          class="flex min-h-12 w-full items-center gap-3 text-start text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary enabled:hover:bg-muted disabled:opacity-50"
          :class="item.color === 'error' ? 'text-error' : 'text-highlighted'"
          :disabled="item.disabled || item.loading"
          @click="select(item)"
        >
          <UIcon
            v-if="item.icon"
            :name="item.icon"
            class="size-4.5 shrink-0"
            :class="{ 'text-toned': item.color !== 'error' }"
          />
          <span>{{ item.label }}</span>
          <UIcon
            v-if="item.loading"
            name="i-lucide-loader-circle"
            class="ms-auto size-4.5 shrink-0 animate-spin motion-reduce:animate-none"
          />
        </button>
      </div>
    </template>
  </UDrawer>
</template>
