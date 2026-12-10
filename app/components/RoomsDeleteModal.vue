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
useOverlayBack(open);

const toast = useToast();
const busy = ref(false);

async function onConfirm() {
  if (busy.value) {
    return;
  }
  busy.value = true;
  try {
    const res = await $fetch<ApiResponse<{ deletedAt: string }>>(`/api/rooms/${props.roomId}`, {
      method: "DELETE",
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    toast.add({ icon: "i-lucide-circle-check", title: t("rooms.room_deleted"), color: "success" });
    open.value = false;
    emits("deleted");
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      color: "error",
      title: t("common.error"),
      description: error instanceof Error ? error.message : t("rooms.could_not_delete_room"),
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UDrawer
    v-model:open="open"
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
      <div class="space-y-4">
        <div class="flex items-center gap-3">
          <div class="grid size-10 shrink-0 place-items-center rounded-lg bg-error/10 text-error">
            <UIcon name="i-lucide-trash-2" class="size-5" />
          </div>
          <p class="text-base font-bold wrap-anywhere text-highlighted">
            {{ $t("rooms.delete_room_question", { name: roomName }) }}
          </p>
        </div>

        <p class="rounded-xl bg-elevated p-3.5 text-sm leading-relaxed text-toned">
          {{ $t("rooms.this_room_will_disappear_from_everyone_s_lists_history_is_kept_for_30_") }}
        </p>
      </div>
    </template>

    <template #footer>
      <UButton
        :label="$t('rooms.delete_room')"
        color="error"
        size="lg"
        block
        :loading="busy"
        class="min-h-12"
        @click="onConfirm"
      />
      <UButton
        :label="$t('common.cancel')"
        color="neutral"
        variant="ghost"
        size="lg"
        block
        :disabled="busy"
        class="min-h-11"
        @click="open = false"
      />
    </template>
  </UDrawer>
</template>
