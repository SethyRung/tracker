<script setup lang="ts">
const colorMode = useColorMode();
const { t } = useI18n();
const open = ref(false);
const options = ["system", "light", "dark"] as const;
const current = computed(() => (colorMode.unknown ? "system" : colorMode.preference));

useOverlayBack(open);

function selectAppearance(option: (typeof options)[number]) {
  colorMode.preference = option;
  open.value = false;
}
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="t('common.appearance')"
    :ui="{
      content: 'rounded-t-2xl',
      container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
      title: 'text-lg font-bold text-highlighted',
    }"
  >
    <slot :label="t(`common.appearance_${current}`)">
      <UButton
        icon="i-lucide-sun-moon"
        color="neutral"
        variant="outline"
        :label="t(`common.appearance_${current}`)"
        :aria-label="`${t('common.appearance')}, ${t(`common.appearance_${current}`)}`"
        class="min-h-11 px-2.5 font-semibold"
      />
    </slot>

    <template #body>
      <div class="divide-y divide-default">
        <button
          v-for="option in options"
          :key="option"
          type="button"
          :aria-pressed="current === option"
          class="flex min-h-13 w-full items-center justify-between gap-3 py-3 text-start text-base font-medium text-highlighted"
          @click="selectAppearance(option)"
        >
          <span>{{ t(`common.appearance_${option}`) }}</span>
          <span
            aria-hidden="true"
            class="flex size-5.5 shrink-0 items-center justify-center rounded-full border-2"
            :class="current === option ? 'border-primary' : 'border-accented'"
          >
            <span v-if="current === option" class="size-2.5 rounded-full bg-primary" />
          </span>
        </button>
      </div>
    </template>
  </UDrawer>
</template>
