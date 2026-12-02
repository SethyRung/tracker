<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { normalizeNationalPhone, PHONE_COUNTRIES } from "#shared/utils/phone-country";
import * as z from "zod";

const { t, locale } = useI18n();

definePageMeta({
  layout: "auth",
  colorMode: "light",
  auth: { only: "guest", redirectTo: "/" },
});

useHead({
  title: "Sign Up · Tracker",
  meta: [
    {
      name: "description",
      content:
        "Create a Tracker account to start tracking shared bills and dual-currency household ledgers.",
    },
  ],
});

const toast = useToast();
const route = useRoute();
const signUp = useSignUp("email");

const countries = computed(() => {
  const names = new Intl.DisplayNames([locale.value], { type: "region" });
  return Object.entries(PHONE_COUNTRIES)
    .map(([value, { callingCode }]) => {
      const name = names.of(value) ?? value;
      return {
        value,
        name,
        label: `${name} (+${callingCode})`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale.value));
});

const authError = computed(() => humaniseAuthError(signUp.error.value));
const isSubmitting = computed(() => signUp.status.value === "pending");

const schema = z
  .object({
    firstName: z
      .string(t("auth.first_name_is_required"))
      .trim()
      .min(1, t("auth.first_name_is_required")),
    lastName: z
      .string(t("auth.last_name_is_required"))
      .trim()
      .min(1, t("auth.last_name_is_required")),
    email: z.email(t("auth.please_enter_a_valid_email_address")),
    country: z.string().refine((value) => !!PHONE_COUNTRIES[value]),
    phone: z.string(),
    password: z
      .string(t("auth.password_is_required"))
      .min(8, t("common.password_must_be_at_least_8_characters")),
    confirmPassword: z
      .string(t("common.please_confirm_your_password"))
      .min(1, t("common.please_confirm_your_password")),
    terms: z
      .boolean(t("auth.you_must_agree_to_the_terms_to_continue"))
      .refine((val) => val === true, {
        message: t("auth.you_must_agree_to_the_terms_to_continue"),
      }),
  })
  .refine((value) => !!normalizeNationalPhone(value.phone, value.country), {
    path: ["phone"],
    message: t("common.enter_a_valid_phone_number"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: t("common.passwords_do_not_match"),
  });

type Schema = z.output<typeof schema>;

const state = reactive<Partial<Schema>>({
  firstName: "",
  lastName: "",
  email: "",
  country: "KH",
  phone: "",
  password: "",
  confirmPassword: "",
  terms: false,
});
const selectedCountry = computed(() =>
  countries.value.find(({ value }) => value === state.country),
);

async function onSubmit(event: FormSubmitEvent<Schema>) {
  const { data } = event;
  const fullName = `${data.firstName} ${data.lastName}`;

  const credentials = {
    email: data.email,
    password: data.password,
    name: fullName,
    phonePrefix: `+${PHONE_COUNTRIES[data.country]!.callingCode}`,
    phoneNumber: data.phone,
  };
  await signUp.execute(credentials);

  if (signUp.error.value) return;

  toast.add({
    title: t("auth.welcome_to_tracker"),
    description: t("auth.account_created_successfully"),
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
        {{ $t("auth.create_account") }}
      </h1>
      <p class="text-toned">
        {{ $t("auth.start_tracking_bills") }}
      </p>
    </div>

    <UAlert v-if="authError" :title="authError.title" :description="authError.description" />

    <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
      <div class="grid grid-cols-2 gap-3">
        <UFormField name="firstName" :label="$t('auth.first_name')" required>
          <UInput
            v-model="state.firstName"
            :placeholder="$t('auth.first_name')"
            autocomplete="given-name"
          />
        </UFormField>

        <UFormField name="lastName" :label="$t('auth.last_name')" required>
          <UInput
            v-model="state.lastName"
            :placeholder="$t('auth.last_name')"
            autocomplete="family-name"
          />
        </UFormField>
      </div>

      <UFormField name="email" :label="$t('auth.email_address')" required>
        <UInput
          v-model="state.email"
          type="email"
          placeholder="you@example.com"
          autocomplete="email"
        />
      </UFormField>

      <div class="grid grid-cols-2 gap-3">
        <UFormField name="country" :label="$t('common.country')" required>
          <USelectMenu
            v-model="state.country"
            :items="countries"
            value-key="value"
            :search-input="{ placeholder: $t('common.search_countries') }"
            :filter-fields="['label', 'value']"
          >
            <template #default>
              <span class="truncate">{{ selectedCountry?.name }}</span>
            </template>
          </USelectMenu>
        </UFormField>

        <UFormField name="phone" :label="$t('common.phone_number')" required>
          <UInput
            v-model="state.phone"
            type="tel"
            :placeholder="state.country === 'KH' ? '012 345 678' : $t('common.phone_number')"
            autocomplete="tel-national"
          />
        </UFormField>
      </div>

      <UFormField name="password" :label="$t('auth.password')" required>
        <AuthPasswordInput v-model="state.password" :placeholder="$t('auth.create_a_password')" />
      </UFormField>

      <UFormField name="confirmPassword" :label="$t('auth.confirm_password')" required>
        <AuthPasswordInput
          v-model="state.confirmPassword"
          :placeholder="$t('auth.confirm_your_password')"
          confirmation
        />
      </UFormField>

      <UFormField name="terms">
        <UCheckbox
          v-model="state.terms"
          :label="$t('auth.i_agree_to_the_terms_of_service_privacy_policy_and_household_rules')"
        />
      </UFormField>

      <UButton type="submit" :label="$t('auth.create_account')" :loading="isSubmitting" />
    </UForm>

    <p class="mt-1 text-center text-sm">
      <NuxtLink
        :to="{ path: '/sign-in', query: { redirect: route.query.redirect } }"
        class="inline-flex min-h-11 items-center font-semibold text-highlighted underline underline-offset-2 hover:text-toned"
      >
        {{ $t("auth.back_to_sign_in") }}
      </NuxtLink>
    </p>
  </div>
</template>
