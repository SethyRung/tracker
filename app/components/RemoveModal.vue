<script lang="ts">
interface RemoveModalProps {
  title?: string;
  description?: string;
  onDelete: (close: () => void) => Promise<void>;
}
</script>

<script setup lang="ts">
const props = defineProps<RemoveModalProps>();
const open = defineModel<boolean>("open", { default: false });

const { isMD } = useBreakpoints();

const busy = ref(false);
async function onConfirm(close: () => void) {
  busy.value = true;
  try {
    await props.onDelete(close);
  } catch (e) {
    console.error(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Panel
    v-model:open="open"
    :title="props.title ?? $t('common.delete_this_data')"
    :modal="{ ui: { footer: 'justify-end' } }"
  >
    <slot />

    <template #body>
      <p class="text-toned">
        {{ props.description ?? $t("common.this_data_will_be_permanently_removed_from_the_room") }}
      </p>
    </template>

    <template #footer="{ close }">
      <UButton
        v-if="isMD"
        :label="$t('common.cancel')"
        color="neutral"
        variant="ghost"
        :disabled="busy"
        @click="close"
      />

      <UButton
        :label="$t('common.delete')"
        color="error"
        :block="!isMD"
        :loading="busy"
        @click="onConfirm(close)"
      />
    </template>
  </Panel>
</template>
