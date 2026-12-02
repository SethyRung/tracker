<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import * as z from "zod";

const { t } = useI18n();

definePageMeta({
  layout: "auth",
  colorMode: "light",
  auth: { only: "guest", redirectTo: "/" },
});

useHead({
  title: "Set New Password · Tracker",
  meta: [
    {
      name: "description",
      content: "Choose a new password for your Tracker household account.",
    },
  ],
});

const route = useRoute();
const toast = useToast();

const authError = ref<ReturnType<typeof humaniseAuthError>>(null);
const isSubmitting = ref(false);

const token = computed(() => {
  const raw = route.query.token;
  return typeof raw === "string" ? raw : "";
});

const hasToken = computed(() => token.value.trim().length > 0);

const schema = z
  .object({
    password: z
      .string(t("auth.password_is_required"))
      .min(8, t("common.password_must_be_at_least_8_characters")),
    confirmPassword: z
      .string(t("common.please_confirm_your_password"))
      .min(8, t("common.please_confirm_your_password")),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: t("common.passwords_do_not_match"),
    path: ["confirmPassword"],
  });

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  password: "",
  confirmPassword: "",
});

async function onSubmit(event: FormSubmitEvent<Schema>) {
  const { data } = event;
  if (!token.value) return;

  isSubmitting.value = true;
  authError.value = null;

  try {
    const client = useAuthClient();
    if (!client) {
      authError.value = {
        title: t("auth.could_not_update_password"),
        description: t("auth.try_again_in_a_moment"),
      };
      return;
    }

    const { error } = await client.resetPassword({
      newPassword: data.password,
      token: token.value,
    });
    if (error) {
      authError.value = humaniseAuthError(error);
      return;
    }

    toast.add({
      title: t("auth.password_updated"),
      color: "success",
    });

    await navigateTo("/sign-in");
  } catch (error) {
    authError.value = humaniseAuthError(error as { code?: string; message?: string });
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div>
    <div class="mb-6 space-y-1.5">
      <h1
        class="font-serif text-3xl leading-tight font-bold tracking-tight text-highlighted sm:text-4xl"
      >
        {{ $t(hasToken ? "auth.reset_password" : "auth.link_expired") }}
      </h1>
      <p class="text-toned">
        {{
          $t(
            hasToken
              ? "auth.choose_new_password"
              : "auth.this_reset_link_is_invalid_already_used_or_has_expired",
          )
        }}
      </p>
    </div>

    <UButton v-if="!hasToken" to="/forgot-password" :label="$t('auth.request_a_new_link')" />

    <template v-else>
      <UAlert v-if="authError" :title="authError.title" :description="authError.description" />

      <UForm :schema="schema" :state="state" class="space-y-5" @submit="onSubmit">
        <UFormField name="password" :label="$t('common.new_password')" required>
          <AuthPasswordInput
            v-model="state.password"
            :placeholder="$t('auth.create_a_new_password')"
          />
        </UFormField>

        <UFormField name="confirmPassword" :label="$t('auth.confirm_password')" required>
          <AuthPasswordInput
            v-model="state.confirmPassword"
            :placeholder="$t('auth.confirm_your_password')"
            confirmation
          />
        </UFormField>

        <UButton type="submit" :label="$t('auth.reset_password')" :loading="isSubmitting" />
      </UForm>
    </template>

    <p class="mt-1 text-center text-sm">
      <NuxtLink
        to="/sign-in"
        class="inline-flex min-h-11 items-center font-semibold text-highlighted underline underline-offset-2 hover:text-toned"
      >
        {{ $t("auth.back_to_sign_in") }}
      </NuxtLink>
    </p>
  </div>
</template>
