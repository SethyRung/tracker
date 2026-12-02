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
  title: "Sign In · Tracker",
  meta: [
    {
      name: "description",
      content: "Sign in to your Tracker account to manage your household ledgers.",
    },
  ],
});

const toast = useToast();
const route = useRoute();
const signIn = useSignIn("email");

const authError = computed(() => humaniseAuthError(signIn.error.value));
const isSubmitting = computed(() => signIn.status.value === "pending");

const schema = z.object({
  email: z.email(t("auth.please_enter_a_valid_email_address")),
  password: z
    .string(t("auth.password_is_required"))
    .min(8, t("common.password_must_be_at_least_8_characters")),
  remember: z.boolean(t("auth.choose_whether_to_stay_signed_in")),
});

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  email: "",
  password: "",
  remember: true,
});

async function onSubmit(event: FormSubmitEvent<Schema>) {
  const { data } = event;
  await signIn.execute({
    email: data.email,
    password: data.password,
    rememberMe: data.remember,
  });

  if (signIn.error.value) return;

  toast.add({
    title: t("auth.welcome_back"),
    color: "success",
  });
}
</script>

<template>
  <div>
    <div class="mb-6 space-y-1.5">
      <h1
        class="font-serif text-3xl leading-tight font-bold tracking-tight text-highlighted sm:text-4xl"
      >
        {{ $t("auth.sign_in") }}
      </h1>
      <p class="text-toned">
        {{ $t("auth.manage_shared_bills") }}
      </p>
    </div>

    <UAlert v-if="authError" :title="authError.title" :description="authError.description" />

    <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
      <UFormField name="email" :label="$t('auth.email_address')" required>
        <UInput
          v-model="state.email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
        />
      </UFormField>

      <div>
        <UFormField name="password" :label="$t('auth.password')" required>
          <AuthPasswordInput
            v-model="state.password"
            :placeholder="$t('auth.enter_your_password')"
            autocomplete="current-password"
          />
        </UFormField>
        <div class="flex justify-end">
          <NuxtLink
            to="/forgot-password"
            class="inline-flex min-h-11 items-center text-sm text-highlighted underline underline-offset-2 hover:text-toned"
          >
            {{ $t("auth.forgot_password") }}
          </NuxtLink>
        </div>
      </div>

      <UFormField name="remember">
        <UCheckbox v-model="state.remember" :label="$t('auth.remember_this_device')" />
      </UFormField>

      <UButton type="submit" :label="$t('auth.sign_in')" :loading="isSubmitting" />
    </UForm>

    <p class="mt-1 text-center text-sm text-default">
      {{ $t("auth.new_to_tracker") }}
      <NuxtLink
        :to="{ path: '/sign-up', query: { redirect: route.query.redirect } }"
        class="inline-flex min-h-11 items-center font-semibold text-highlighted underline underline-offset-2 hover:text-toned"
      >
        {{ $t("auth.create_account") }}
      </NuxtLink>
    </p>
  </div>
</template>
