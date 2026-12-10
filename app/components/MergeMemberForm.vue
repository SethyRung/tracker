<script setup lang="ts">
import type { ApiResponse } from "#shared/types/response";

const { t } = useI18n();

type Member = {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  positions: Array<{ currency: string; formatted: string }>;
};
const props = defineProps<{
  roomId: string;
  source: Member | null;
  members: Array<Member>;
}>();
const emit = defineEmits<{ refresh: [] }>();
const open = defineModel<boolean>("open", { default: false });
useOverlayBack(open);
const targetId = ref("");
const saving = ref(false);
const toast = useToast();
const targets = computed(() => props.members.filter((member) => member.userId));
const options = computed(() =>
  targets.value.map((member) => ({
    label: member.name,
    description: member.email,
    value: member.id,
  })),
);
const target = computed(() => targets.value.find((member) => member.id === targetId.value));
watch(open, () => {
  targetId.value = "";
});

async function merge() {
  if (!props.source || !target.value || saving.value) {
    return;
  }
  saving.value = true;
  try {
    const result = await $fetch<ApiResponse<unknown>>(`/api/rooms/${props.roomId}/members/merge`, {
      method: "POST",
      body: { sourceId: props.source.id, targetId: target.value.id },
    });
    if (!isSuccessResponse(result)) {
      throw new Error(result.status.message);
    }
    open.value = false;
    emit("refresh");
    toast.add({
      title: t("members.roommates_merged"),
      color: "success",
      icon: "i-lucide-circle-check",
    });
  } catch (error) {
    toast.add({
      title: t("members.could_not_merge_roommates"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
      duration: 0,
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('members.merge_roommates')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :dismissible="!saving"
    :close="{ disabled: saving }"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-4">
        <p class="text-sm text-muted">
          {{ $t("members.combine_this_placeholder_with_a_joined_roommate_this_cannot_be_undone") }}
        </p>
        <UFormField :label="$t('members.joined_roommate')">
          <USelect
            v-model="targetId"
            :items="options"
            :placeholder="$t('common.choose_a_roommate')"
            :disabled="saving"
            size="lg"
            class="min-h-11 w-full"
          />
        </UFormField>
        <div v-if="source && target" class="space-y-3 rounded-lg border border-default p-4">
          <p class="text-sm text-muted">
            {{ $t("members.review_current_month_balances_before_merging") }}
          </p>
          <div
            v-for="member in [source, target]"
            :key="member.id"
            class="flex justify-between gap-4 text-sm"
          >
            <span class="font-semibold">{{ member.name }}</span>
            <span class="text-right font-sans">{{
              member.positions
                .map((position) => `${position.currency} ${position.formatted}`)
                .join(" · ")
            }}</span>
          </div>
          <p class="text-xs text-muted">
            {{ $t("members.all_bill_history_will_belong_to") }} {{ target.name }}.
          </p>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        :label="$t('members.confirm_merge')"
        :disabled="!target"
        :loading="saving"
        block
        size="lg"
        class="mx-auto min-h-11 max-w-xl"
        @click="merge"
      />
    </template>
  </UModal>
</template>
