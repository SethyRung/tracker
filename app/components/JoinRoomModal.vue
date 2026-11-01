<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const { t } = useI18n();

const open = defineModel<boolean>("open", { default: false });

const schema = z.object({
  inviteInput: z
    .string(t("rooms.paste_your_invite_code_or_link"))
    .trim()
    .min(1, t("rooms.paste_your_invite_code_or_link")),
});
type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({ inviteInput: "" });
const submitError = ref("");

const { isMD } = useBreakpoints();

watch(open, (isOpen) => {
  if (isOpen) {
    state.inviteInput = "";
    submitError.value = "";
  }
});

async function onSubmit(event: FormSubmitEvent<Schema>) {
  const token = extractInviteToken(event.data.inviteInput);
  if (!token) {
    submitError.value = "Paste your invite code or link.";
    return;
  }
  open.value = false;
  await navigateTo(`/join/${encodeURIComponent(token)}`);
}
</script>

<template>
  <Panel
    v-model:open="open"
    :title="$t('rooms.join_a_household')"
    :description="$t('rooms.paste_the_invite_code_or_link_you_ll_confirm_the_room_before_joining')"
  >
    <slot />

    <template #body>
      <UForm
        id="join-room-form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField :label="$t('rooms.invite_code_or_link')" name="inviteInput" required>
          <UInput
            v-model="state.inviteInput"
            icon="i-lucide-ticket"
            :placeholder="$t('rooms.code_or_link')"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="off"
            autofocus
            :ui="{ root: 'w-full', base: 'font-sans' }"
          />
        </UFormField>

        <UAlert
          v-if="submitError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-x"
          :title="submitError"
        />
      </UForm>
    </template>

    <template #footer="{ close }">
      <div class="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <UButton
          :label="$t('common.cancel')"
          color="neutral"
          variant="ghost"
          :block="!isMD"
          @click="close"
        />
        <UButton
          type="submit"
          form="join-room-form"
          :label="$t('rooms.continue')"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          :block="!isMD"
        />
      </div>
    </template>
  </Panel>
</template>
