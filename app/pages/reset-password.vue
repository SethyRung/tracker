<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import * as z from "zod";

const { t } = useI18n();

definePageMeta({
  layout: "auth",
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

const showPassword = ref(false);
const showConfirmPassword = ref(false);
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

const fieldUi = {
  label: "font-sans text-xs font-semibold tracking-wider text-toned uppercase",
};

const inputUi = {
  base: "bg-muted font-sans",
  trailing: "pe-1.5",
};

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

    await client.resetPassword({
      newPassword: data.password,
      token: token.value,
    });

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
  <div class="space-y-4">
    <div class="flex items-center justify-between px-0.5">
      <UBadge color="primary" variant="subtle" size="sm" class="font-sans tracking-wider uppercase">
        <span class="size-1.5 rounded-full bg-primary" />
        {{ $t("auth.account_recovery") }}
      </UBadge>
    </div>

    <section
      v-if="!hasToken"
      class="space-y-6 rounded-2xl border border-default bg-default p-5 shadow-xl sm:p-8"
    >
      <div class="flex items-start gap-3.5">
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-xl border border-error/30 bg-error/10 text-error"
        >
          <UIcon name="i-lucide-link-2-off" class="size-5" />
        </span>
        <div>
          <h1 class="font-serif text-xl font-bold tracking-tight text-highlighted sm:text-[26px]">
            {{ $t("auth.link_expired") }}
          </h1>
          <p class="mt-1 text-sm text-muted">
            {{ $t("auth.this_reset_link_is_invalid_already_used_or_has_expired") }}
          </p>
        </div>
      </div>

      <UButton to="/forgot-password" size="lg" block class="font-bold">
        {{ $t("auth.request_a_new_link") }}
        <UIcon name="i-lucide-arrow-right" class="size-4" />
      </UButton>

      <div class="flex justify-center border-t border-default pt-2">
        <NuxtLink to="/sign-in" class="text-xs font-semibold text-primary hover:underline">
          {{ $t("auth.back_to_sign_in") }}
        </NuxtLink>
      </div>
    </section>

    <section
      v-else
      class="space-y-6 rounded-2xl border border-default bg-default p-5 shadow-xl sm:p-8"
    >
      <div class="flex items-start gap-3.5">
        <span
          class="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"
        >
          <UIcon name="i-lucide-key-round" class="size-5" />
        </span>
        <div>
          <h1 class="font-serif text-xl font-bold tracking-tight text-highlighted sm:text-[26px]">
            {{ $t("auth.set_a_new_password") }}
          </h1>
          <p class="mt-1 text-sm text-muted">
            {{ $t("auth.choose_a_password_for_this_household_account") }}
          </p>
        </div>
      </div>

      <UAlert
        v-if="authError"
        icon="i-lucide-alert-circle"
        :title="authError.title"
        :description="authError.description"
        color="error"
        variant="subtle"
      />

      <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
        <UFormField name="password" :label="$t('common.new_password')" required :ui="fieldUi">
          <UInput
            v-model="state.password"
            :type="showPassword ? 'text' : 'password'"
            :placeholder="$t('auth.create_a_new_password')"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="new-password"
            class="w-full"
            :ui="inputUi"
          >
            <template #trailing>
              <UButton
                :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="showPassword ? $t('auth.hide_password') : $t('auth.show_password')"
                @click="showPassword = !showPassword"
              />
            </template>
          </UInput>
        </UFormField>

        <UFormField
          name="confirmPassword"
          :label="$t('auth.confirm_password')"
          required
          :ui="fieldUi"
        >
          <UInput
            v-model="state.confirmPassword"
            :type="showConfirmPassword ? 'text' : 'password'"
            :placeholder="$t('auth.confirm_your_password')"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="new-password"
            class="w-full"
            :ui="inputUi"
          >
            <template #trailing>
              <UButton
                :icon="showConfirmPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="
                  showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                "
                @click="showConfirmPassword = !showConfirmPassword"
              />
            </template>
          </UInput>
        </UFormField>

        <UButton type="submit" size="lg" block class="font-bold" :loading="isSubmitting">
          {{ $t("common.update_password") }}
          <UIcon name="i-lucide-arrow-right" class="size-4" />
        </UButton>
      </UForm>

      <div class="flex justify-center border-t border-default pt-2">
        <NuxtLink to="/sign-in" class="text-xs font-semibold text-primary hover:underline">
          {{ $t("auth.back_to_sign_in") }}
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
