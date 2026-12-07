<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from "@nuxt/ui";

const open = defineModel<boolean>("open", { default: false });

const props = defineProps<{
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

const menuItems = computed<Array<NavigationMenuItem>>(() =>
  props.items.map((item) => ({
    label: item.label,
    icon: item.icon,
    disabled: item.disabled || item.loading,
    trailingIcon: item.loading ? "i-lucide-loader-circle" : undefined,
    onSelect: () => select(item),
    ui: {
      ...(item.color === "error" && { link: "text-error", linkLeadingIcon: "text-error" }),
      ...(item.loading && { linkTrailingIcon: "animate-spin" }),
    },
  })),
);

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
      title: 'truncate',
      description: 'truncate',
    }"
    @after:leave="flush"
  >
    <template #body>
      <UNavigationMenu
        orientation="vertical"
        color="neutral"
        variant="link"
        :items="menuItems"
        class="w-full"
        :ui="{ link: 'px-0', list: 'w-full' }"
      />
    </template>
  </UDrawer>
</template>
