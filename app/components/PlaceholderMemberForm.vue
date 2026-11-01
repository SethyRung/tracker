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
              ...(color ? { color } : {}),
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
  <Panel
    v-model:open="open"
    :title="member ? $t('members.edit_roommate') : $t('members.add_roommate')"
    :description="$t('members.add_someone_now_they_can_join_the_room_later')"
  >
    <template #body>
      <UForm
        id="placeholder-member-form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField :label="$t('common.name')" name="name" required
          ><UInput v-model="state.name" class="w-full" autofocus
        /></UFormField>
        <UFormField :label="$t('common.email')" name="email" :hint="$t('common.optional')"
          ><UInput v-model="state.email" type="email" class="w-full"
        /></UFormField>
        <UFormField
          :label="$t('members.phone')"
          name="phone"
          :hint="$t('common.optional')"
          :description="$t('common.include_the_country_code_for_example_855')"
          ><UInput v-model="state.phone" type="tel" class="w-full"
        /></UFormField>
        <UFormField :label="$t('members.color')" name="color" :hint="$t('common.optional')">
          <div class="flex flex-wrap gap-2">
            <button
              v-for="color in MEMBER_COLORS"
              :key="color"
              type="button"
              class="size-7 rounded-full border border-default"
              :class="{
                'ring-2 ring-primary ring-offset-2 ring-offset-default': state.color === color,
              }"
              :style="{ backgroundColor: color }"
              :aria-label="`Use accent color ${color}`"
              :aria-pressed="state.color === color"
              @click="state.color = color"
            />
          </div>
        </UFormField>
      </UForm>
    </template>
    <template #footer="{ close }">
      <div class="flex w-full justify-end gap-2">
        <UButton :label="$t('common.cancel')" color="neutral" variant="ghost" @click="close" /><UButton
          type="submit"
          form="placeholder-member-form"
          :label="$t('members.save')"
          :loading="saving"
        />
      </div>
    </template>
  </Panel>
</template>
