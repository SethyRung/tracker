<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { z } from "zod";

const { t } = useI18n();

definePageMeta({
  layout: "auth",
  auth: { only: "guest", redirectTo: "/" },
});

useHead({
  title: "Reset Password · Tracker",
  meta: [
    {
      name: "description",
      content: "Reset your Tracker account password securely.",
    },
  ],
});

const COOLDOWN_SECONDS = 60;

const submitted = ref(false);
const submittedEmail = ref("");
const authError = ref<ReturnType<typeof humaniseAuthError>>(null);
const isSubmitting = ref(false);
const secondsLeft = ref(0);

let cooldownTimer: ReturnType<typeof setInterval> | null = null;

const inCooldown = computed(() => secondsLeft.value > 0);

const schema = z.object({
  email: z.email(t("common.enter_a_valid_email")),
});

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  email: "",
});

function onSubmit(event: FormSubmitEvent<Schema>) {
  return sendResetLink(event.data.email);
}

async function sendResetLink(email: string) {
  if (inCooldown.value || isSubmitting.value) {
    return;
  }

  isSubmitting.value = true;
  authError.value = null;

  try {
    const client = useAuthClient();
    if (!client) {
      authError.value = {
        title: t("auth.could_not_send_reset_link"),
        description: t("auth.try_again_in_a_moment"),
      };
      return;
    }

    const { error } = await client.requestPasswordReset({
      email,
      redirectTo: "/reset-password",
    });
    if (error) {
      authError.value = humaniseAuthError(error);
      return;
    }

    submittedEmail.value = email;
    submitted.value = true;
    startCooldown();
  } catch (error) {
    authError.value = humaniseAuthError(error as { code?: string; message?: string });
  } finally {
    isSubmitting.value = false;
  }
}

function startCooldown() {
  secondsLeft.value = COOLDOWN_SECONDS;
  if (cooldownTimer) {
    clearInterval(cooldownTimer);
  }
  cooldownTimer = setInterval(() => {
    secondsLeft.value -= 1;
    if (secondsLeft.value <= 0 && cooldownTimer) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }, 1000);
}

function tryAnother() {
  if (inCooldown.value) {
    return;
  }
  submitted.value = false;
  submittedEmail.value = "";
  state.email = "";
  authError.value = null;
}

onUnmounted(() => {
  if (cooldownTimer) {
    clearInterval(cooldownTimer);
  }
});
</script>

<template>
  <div>
    <div class="mb-6 space-y-1.5">
      <h1
        class="font-serif text-3xl leading-tight font-bold tracking-tight text-highlighted sm:text-4xl"
      >
        {{ $t(submitted ? "auth.check_your_email" : "auth.forgot_password") }}
      </h1>
      <p v-if="submitted" role="status" class="wrap-anywhere text-toned">
        {{ $t("auth.reset_email_instructions", { email: submittedEmail }) }}
      </p>
      <p v-else class="text-toned">
        {{ $t("auth.enter_email_for_reset_link") }}
      </p>
    </div>

    <UAlert v-if="authError" :title="authError.title" :description="authError.description" />

    <UForm v-if="!submitted" :schema="schema" :state="state" class="space-y-5" @submit="onSubmit">
      <UFormField name="email" :label="$t('common.email')" required>
        <UInput
          v-model="state.email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
        />
      </UFormField>

      <UButton
        type="submit"
        :label="$t('auth.send_reset_link')"
        :loading="isSubmitting"
        :disabled="inCooldown"
      />
    </UForm>

    <div v-else class="space-y-1">
      <UButton
        :label="
          inCooldown
            ? $t('auth.resend_email_in', { seconds: secondsLeft })
            : $t('auth.resend_email')
        "
        :disabled="inCooldown"
        :loading="isSubmitting"
        @click="sendResetLink(submittedEmail)"
      />
      <UButton
        :label="$t('auth.try_another_email')"
        color="neutral"
        variant="ghost"
        class="min-h-11 font-medium"
        :disabled="inCooldown || isSubmitting"
        @click="tryAnother"
      />
    </div>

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
