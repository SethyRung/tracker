<script lang="ts">
interface RemoveModalProps {
  title?: string;
  description?: string;
  confirmLabel?: string;
  onDelete: (close: () => void) => Promise<void>;
}
</script>

<script setup lang="ts">
import { consola } from "consola/basic";

const props = defineProps<RemoveModalProps>();
const open = defineModel<boolean>("open", { default: false });
useOverlayBack(open);

const busy = ref(false);
async function onConfirm() {
  if (busy.value) {
    return;
  }
  busy.value = true;
  try {
    await props.onDelete(() => {
      open.value = false;
    });
  } catch (error) {
    consola.error(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="props.title ?? $t('common.delete_this_data')"
    fixed
    :dismissible="!busy"
    :ui="{
      content: 'rounded-t-2xl',
      container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
    }"
  >
    <template v-if="$slots.default" #default>
      <slot />
    </template>

    <template #body>
      <slot name="body">
        <p class="text-toned">
          {{
            props.description ?? $t("common.this_data_will_be_permanently_removed_from_the_room")
          }}
        </p>
      </slot>
    </template>

    <template #footer>
      <slot name="footer">
        <UButton
          :label="props.confirmLabel ?? $t('common.delete')"
          block
          size="lg"
          :loading="busy"
          class="min-h-11"
          @click="onConfirm"
        />

        <UButton
          :label="$t('common.cancel')"
          color="neutral"
          variant="ghost"
          block
          size="lg"
          :disabled="busy"
          class="min-h-11"
          @click="open = false"
        />
      </slot>
    </template>
  </UDrawer>
</template>
