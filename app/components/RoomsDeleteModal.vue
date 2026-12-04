<script setup lang="ts">
import type { ApiResponse } from "#shared/types/response";

const { t } = useI18n();

const props = defineProps<{
  roomId: string;
  roomName: string;
}>();

const emits = defineEmits<{
  deleted: [];
}>();

const open = defineModel<boolean>("open");

const toast = useToast();
const busy = ref(false);

const { isMD } = useBreakpoints();

async function onConfirm() {
  if (busy.value) return;
  busy.value = true;
  try {
    const res = await $fetch<ApiResponse<{ deletedAt: string }>>(`/api/rooms/${props.roomId}`, {
      method: "DELETE",
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    toast.add({ icon: "i-lucide-circle-check", title: t("rooms.room_deleted"), color: "success" });
    open.value = false;
    emits("deleted");
  } catch (e) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      description: e instanceof Error ? e.message : t("rooms.could_not_delete_room"),
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Panel
    v-model:open="open"
    :title="`Delete ${roomName}?`"
    :modal="{ ui: { footer: 'justify-end' } }"
  >
    <slot></slot>

    <template #body>
      <p class="text-toned">
        {{ $t("rooms.this_room_will_disappear_from_everyone_s_lists_history_is_kept_for_30_") }}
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
        :label="$t('rooms.delete_room')"
        color="error"
        :block="!isMD"
        :loading="busy"
        @click="onConfirm"
      />
    </template>
  </Panel>
</template>
