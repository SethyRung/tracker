<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const open = defineModel<boolean>("open", { default: false });
const { t } = useI18n();
const formId = useId();
const state = reactive({ inviteInput: "" });

const schema = computed(() =>
  z.object({
    inviteInput: z
      .string()
      .transform(extractInviteToken)
      .pipe(z.string().min(1, t("rooms.paste_your_invite_code_or_link"))),
  }),
);

watch(open, (isOpen) => {
  if (isOpen) state.inviteInput = "";
});

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema.value>>) {
  await navigateTo(`/join/${encodeURIComponent(event.data.inviteInput)}`);
  open.value = false;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('rooms.join_room')"
    fullscreen
    :ui="{
      content: 'z-50 divide-y-0',
      header: 'relative min-h-14 shrink-0 justify-center px-16 py-0',
      body: 'min-h-0 overscroll-contain px-5 py-6',
      close: 'inset-e-2 top-1/2 size-11 -translate-y-1/2 justify-center',
      footer: 'shrink-0 px-5 py-4',
    }"
  >
    <template #body>
      <div class="space-y-6">
        <div class="space-y-2">
          <h2 class="font-serif text-3xl font-bold text-highlighted">
            {{ $t("rooms.enter_an_invite") }}
          </h2>
          <p class="text-sm text-muted">{{ $t("rooms.invite_instructions") }}</p>
        </div>

        <UForm :id="formId" :schema="schema" :state="state" @submit="onSubmit">
          <UFormField :label="$t('rooms.invite_code_or_link')" name="inviteInput">
            <UInput
              v-model="state.inviteInput"
              icon="i-lucide-ticket"
              :placeholder="$t('rooms.paste_code_or_link')"
              size="lg"
              autocomplete="off"
              autocapitalize="off"
              :spellcheck="false"
              class="w-full"
              :ui="{ base: 'min-h-12' }"
            />
          </UFormField>
        </UForm>
      </div>
    </template>

    <template #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('rooms.continue')"
        size="lg"
        block
        class="min-h-13"
      />
    </template>
  </UModal>
</template>
