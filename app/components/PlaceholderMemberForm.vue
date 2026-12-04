<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ApiResponse } from "#shared/types/response";
import { MEMBER_COLORS } from "#shared/types/member-color";
import { normalizePhone } from "#shared/utils/contact";

const { t } = useI18n();

const props = defineProps<{
  roomId: string;
  member?: {
    id: string;
    nickname: string | null;
    email: string;
    contactPhone: string | null;
    color: string | null;
  } | null;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ refresh: [] }>();
const toast = useToast();
const saving = ref(false);
const formId = useId();
const schema = z.object({
  name: z.string().trim().min(1, t("common.name_is_required")).max(80),
  email: z.string().trim().email(t("members.enter_a_valid_email")).or(z.literal("")),
  phone: z
    .string()
    .trim()
    .refine(
      (value) => !value || !!normalizePhone(value),
      t("common.use_an_international_phone_number"),
    ),
  color: z.string(),
});
const state = reactive({ name: "", email: "", phone: "", color: "" });

watch(open, (isOpen) => {
  if (!isOpen) return;
  state.name = props.member?.nickname ?? "";
  state.email = props.member?.email ?? "";
  state.phone = props.member?.contactPhone ?? "";
  state.color = props.member?.color ?? "";
});

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (saving.value) return;
  saving.value = true;
  const { name, email, phone, color } = event.data;
  try {
    const result = props.member
      ? await $fetch<ApiResponse<unknown>>(
          `/api/rooms/${props.roomId}/members/${props.member.id}`,
          {
            method: "PATCH",
            body: {
              nickname: name,
              contactEmail: email || null,
              contactPhone: phone || null,
              color: color || null,
            },
          },
        )
      : await $fetch<ApiResponse<unknown>>(`/api/rooms/${props.roomId}/members`, {
          method: "POST",
          body: { name, email, phone, ...(color ? { color } : {}) },
        });
    if (!isSuccessResponse(result)) throw new Error(result.status.message);
    open.value = false;
    emit("refresh");
    toast.add({
      title: props.member ? t("members.roommate_updated") : t("members.roommate_added"),
      color: "success",
      icon: "i-lucide-circle-check",
    });
  } catch (error) {
    toast.add({
      title: t("members.could_not_save_roommate"),
      description: getErrorMessage(error, "Please try again."),
      color: "error",
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="member ? $t('members.edit_roommate') : $t('members.add_roommate')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :dismissible="!saving"
    :close="{ disabled: saving }"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <UForm
        :id="formId"
        :schema="schema"
        :state="state"
        class="mx-auto w-full max-w-xl space-y-5"
        @submit="onSubmit"
      >
        <p v-if="!member" class="text-sm text-muted">
          {{ $t("members.add_someone_now_they_can_join_the_room_later") }}
        </p>
        <UFormField :label="$t('common.name')" name="name" required>
          <UInput v-model="state.name" class="w-full" size="lg" />
        </UFormField>
        <UFormField :label="$t('common.email')" name="email" :hint="$t('common.optional')">
          <UInput
            v-model="state.email"
            type="email"
            placeholder="name@example.com"
            class="w-full"
            size="lg"
          />
        </UFormField>
        <UFormField
          :label="$t('members.phone')"
          name="phone"
          :hint="$t('common.optional')"
          :description="$t('common.include_the_country_code_for_example_855')"
        >
          <UInput
            v-model="state.phone"
            type="tel"
            placeholder="+855 12 345 678"
            class="w-full"
            size="lg"
          />
        </UFormField>
        <UFormField :label="$t('members.color')" name="color" :hint="$t('common.optional')">
          <div class="grid max-w-sm grid-cols-4 min-[360px]:grid-cols-8">
            <button
              v-for="color in MEMBER_COLORS"
              :key="color"
              type="button"
              class="grid min-h-11 place-items-center rounded-lg"
              :aria-label="$t('members.use_color', { color })"
              :aria-pressed="state.color === color"
              @click="state.color = state.color === color ? '' : color"
            >
              <span
                class="grid size-7 place-items-center rounded-full border border-default"
                :class="{
                  'ring-2 ring-primary ring-offset-2 ring-offset-default': state.color === color,
                }"
                :style="{ backgroundColor: color }"
              >
                <UIcon
                  v-if="state.color === color"
                  name="i-lucide-check"
                  class="size-4 text-highlighted"
                />
              </span>
            </button>
          </div>
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('members.save_roommate')"
        :loading="saving"
        block
        size="lg"
        class="mx-auto min-h-11 max-w-xl rounded-lg"
      />
    </template>
  </UModal>
</template>
