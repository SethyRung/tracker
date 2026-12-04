<script setup lang="ts">
import * as z from "zod";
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

const toast = useToast();
const saving = ref(false);
const formId = useId();

const schema = z.object({
  nickname: z
    .string(t("common.enter_a_nickname_or_leave_it_blank"))
    .max(80, t("common.keep_it_under_80_characters")),
});

const state = reactive({ nickname: "" });
const description = computed(() => t("members.nickname_description", { room: props.roomName }));

watch([open, () => props.member], ([isOpen]) => {
  if (!isOpen) return;
  state.nickname = props.member?.nickname ?? "";
});

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  const member = props.member;
  if (!member || saving.value) return;
  saving.value = true;
  try {
    const res = await $fetch<ApiResponse<unknown>>(
      `/api/rooms/${props.roomId}/members/${member.id}`,
      {
        method: "PATCH",
        body: { nickname: event.data.nickname.trim() || null },
      },
    );
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    open.value = false;
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("members.nickname_updated"),
      color: "success",
    });
    emit("refresh");
  } catch (error) {
    toast.add({
      title: t("members.could_not_update_nickname"),
      description: getErrorMessage(error, "Please try again."),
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
    handle-only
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
            :placeholder="$t('members.uses_the_account_name_if_empty')"
            :ui="{ root: 'w-full', base: 'min-h-11' }"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('members.save')"
        :loading="saving"
        block
        size="lg"
        class="min-h-11 rounded-lg"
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
