<script setup lang="ts">
import { z } from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";

const { t } = useI18n();

const props = defineProps<{
  roomId: string;
  roomName: string;
  member?: { id: string; nickname: string | null } | null;
}>();

const emit = defineEmits<{ refresh: [] }>();
const open = defineModel<boolean>("open", { default: false });
useOverlayBack(open);

const toast = useToast();
const saving = ref(false);
const formId = useId();

const schema = z.object({
  nickname: z
    .string(t("common.enter_a_nickname_or_leave_it_blank"))
    .max(80, t("common.max_characters", { max: 80 })),
});

const state = reactive({ nickname: "" });
const description = computed(() => t("members.nickname_description", { room: props.roomName }));

watch([open, () => props.member], ([isOpen]) => {
  if (!isOpen) {
    return;
  }
  state.nickname = props.member?.nickname ?? "";
});

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  const member = props.member;
  if (!member || saving.value) {
    return;
  }
  saving.value = true;
  try {
    const res = await $fetch<ApiResponse<unknown>>(
      `/api/rooms/${props.roomId}/members/${member.id}`,
      {
        method: "PATCH",
        body: { nickname: event.data.nickname.trim() || null },
      },
    );
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    open.value = false;
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.saved"),
      color: "success",
    });
    emit("refresh");
  } catch (error) {
    toast.add({
      title: t("common.could_not_save"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="$t('members.edit_nickname')"
    :description="description"
    fixed
    :dismissible="!saving"
    :ui="{
      content: 'rounded-t-2xl',
      container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
    }"
  >
    <template #body>
      <UForm :id="formId" :schema="schema" :state="state" @submit="onSubmit">
        <UFormField :label="$t('members.nickname')" name="nickname">
          <UInput
            v-model="state.nickname"
            size="lg"
            :placeholder="$t('account.leave_blank_to_use_your_account_name')"
            :ui="{ root: 'w-full', base: 'min-h-11' }"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('common.save')"
        :loading="saving"
        block
        size="lg"
        class="min-h-11"
      />
      <UButton
        :label="$t('common.cancel')"
        color="neutral"
        variant="ghost"
        block
        size="lg"
        class="min-h-11"
        :disabled="saving"
        @click="open = false"
      />
    </template>
  </UDrawer>
</template>
