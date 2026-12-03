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
    :modal="{
      dismissible: !busy,
      close: { disabled: busy },
      ui: { footer: 'justify-end' },
    }"
    :drawer="{ dismissible: !busy, ui: { footer: 'flex-col-reverse' } }"
  >
    <template v-if="$slots.default" #default="slotProps">
      <slot v-bind="slotProps" />
    </template>

    <template #body>
      <p class="text-toned">
        {{ props.description ?? $t("common.this_data_will_be_permanently_removed_from_the_room") }}
      </p>
    </template>

    <template #footer="{ close }">
      <UButton
        :label="$t('common.cancel')"
        color="neutral"
        variant="ghost"
        :block="!isMD"
        :disabled="busy"
        class="min-h-11"
        @click="close"
      />

      <UButton
        :label="$t('common.delete')"
        :block="!isMD"
        :loading="busy"
        class="min-h-11"
        @click="onConfirm(close)"
      />
    </template>
  </Panel>
</template>
