<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { normalizePhone } from "#shared/utils/contact";
import * as z from "zod";

const { t } = useI18n();

definePageMeta({
  layout: "auth",
  auth: { only: "guest", redirectTo: "/" },
});

useHead({
  title: "Sign Up · Tricker",
  meta: [
    {
      name: "description",
      content:
        "Create a Tricker account to start tracking shared bills and dual-currency household ledgers.",
    },
  ],
});

const toast = useToast();
const signUp = useSignUp("email");

const showPassword = ref(false);

const authError = computed(() => humaniseAuthError(signUp.error.value));
const isSubmitting = computed(() => signUp.status.value === "pending");

const schema = z.object({
  firstName: z.string(t("auth.first_name_is_required")).trim().min(1, t("auth.first_name_is_required")),
  lastName: z.string(t("auth.last_name_is_required")).trim().min(1, t("auth.last_name_is_required")),
  email: z.email(t("auth.please_enter_a_valid_email_address")),
  phone: z
    .string()
    .refine((value) => !!normalizePhone(value), t("common.use_an_international_phone_number")),
  password: z
    .string(t("auth.password_is_required"))
    .min(8, t("common.password_must_be_at_least_8_characters")),
  terms: z.boolean(t("auth.you_must_agree_to_the_terms_to_continue")).refine((val) => val === true, {
    message: t("auth.you_must_agree_to_the_terms_to_continue"),
  }),
});

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  terms: false,
});

const fieldUi = {
  label: "font-sans text-xs font-semibold tracking-wider text-toned uppercase",
};

const inputUi = {
  base: "bg-muted font-sans",
};

async function onSubmit(event: FormSubmitEvent<Schema>) {
  const { data } = event;
  const fullName = `${data.firstName} ${data.lastName}`;

  await signUp.execute({
    email: data.email,
    password: data.password,
    name: fullName,
    phone: normalizePhone(data.phone)!,
  });

  if (signUp.error.value) return;

  toast.add({
    title: t("auth.welcome_to_tricker"),
    description: t("auth.account_created_successfully"),
    color: "success",
  });
}
</script>

<template>
  <div class="space-y-4">
    <section class="space-y-6 rounded-2xl border border-default bg-default p-5 shadow-xl sm:p-8">
      <div class="space-y-1.5">
        <UBadge
          :label="$t('auth.new_household_account')"
          color="neutral"
          variant="subtle"
          size="sm"
          class="font-sans tracking-wider uppercase"
        />
        <h1 class="font-serif text-[22px] font-bold tracking-tight text-highlighted sm:text-[26px]">
          {{ $t("auth.create_your_account") }}
        </h1>
        <p class="text-sm text-muted">
          {{ $t("auth.start_a_tricker_account_for_shared_usd_and_khr_household_bills") }}
        </p>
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
        <div class="grid grid-cols-2 gap-3">
          <UFormField name="firstName" :label="$t('auth.first_name')" required :ui="fieldUi">
            <UInput
              v-model="state.firstName"
              :placeholder="$t('auth.first_name')"
              size="lg"
              color="neutral"
              variant="outline"
              autocomplete="given-name"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>

          <UFormField name="lastName" :label="$t('auth.last_name')" required :ui="fieldUi">
            <UInput
              v-model="state.lastName"
              :placeholder="$t('auth.last_name')"
              size="lg"
              color="neutral"
              variant="outline"
              autocomplete="family-name"
              class="w-full"
              :ui="inputUi"
            />
          </UFormField>
        </div>

        <UFormField name="email" :label="$t('auth.email_address')" required :ui="fieldUi">
          <UInput
            v-model="state.email"
            type="email"
            placeholder="name@household.com"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="email"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <UFormField
          name="phone"
          :label="$t('common.phone_number')"
          required
          :ui="fieldUi"
          :description="$t('common.include_the_country_code_for_example_855')"
        >
          <UInput
            v-model="state.phone"
            type="tel"
            placeholder="+855 12 345 678"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="tel"
            class="w-full"
            :ui="inputUi"
          />
        </UFormField>

        <UFormField name="password" :label="$t('auth.password')" required :ui="fieldUi">
          <UInput
            v-model="state.password"
            :type="showPassword ? 'text' : 'password'"
            :placeholder="$t('auth.create_a_password')"
            size="lg"
            color="neutral"
            variant="outline"
            autocomplete="new-password"
            class="w-full"
            :ui="{ ...inputUi, trailing: 'pe-1.5' }"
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

        <UFormField name="terms">
          <div class="flex items-start gap-2.5">
            <UCheckbox v-model="state.terms" color="primary" class="mt-0.5" />
            <span class="text-xs leading-relaxed text-muted">
              {{ $t("auth.i_agree_to_the_terms_of_service_privacy_policy_and_household_rules") }}
            </span>
          </div>
        </UFormField>

        <UButton type="submit" size="lg" block class="font-bold" :loading="isSubmitting">
          {{ $t("auth.create_account") }}
          <UIcon name="i-lucide-arrow-right" class="size-4" />
        </UButton>
      </UForm>

      <div
        class="flex items-center justify-between border-t border-default pt-3 font-sans text-[11px] text-dimmed"
      >
        <span class="flex items-center gap-1.5">
          <span class="size-1.5 rounded-full bg-primary" />
          {{ $t("auth.separate_ledgers") }}
        </span>
        <span>USD · KHR</span>
      </div>
    </section>

    <section
      class="flex items-center justify-between gap-3 rounded-xl border border-default bg-default px-4 py-3.5 text-sm text-muted shadow-sm"
    >
      <span>{{ $t("auth.already_have_an_account") }}</span>
      <NuxtLink to="/sign-in" class="shrink-0 font-semibold text-primary hover:underline">
        {{ $t("auth.sign_in") }}
      </NuxtLink>
    </section>
  </div>
</template>
