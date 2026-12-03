<script setup lang="ts">
import * as z from "zod";

const open = defineModel<boolean>("open", { default: false });
const { t } = useI18n();
const { fetchSession } = useUserSession();
const { refresh } = useRoomMemberships();
const lastRoomId = useLastRoomId();
const formId = useId();

const steps = [
  { title: "rooms.name_your_room", action: "rooms.continue" },
  { title: "rooms.choose_currencies", action: "rooms.continue_to_review" },
  { title: "rooms.review_your_room", action: "rooms.create_room" },
] as const;

const step = ref(0);
const currentStep = computed(() => steps[step.value]!);
const state = reactive({ name: "", currencies: [...CURRENCIES] });
const submitting = ref(false);
const createdRoomId = ref<string>();
const submitError = ref("");

const currencyItems = computed(() => [
  { value: "USD", label: "USD", description: t("rooms.us_dollar") },
  { value: "KHR", label: "KHR", description: t("rooms.cambodian_riel") },
]);

const schema = computed(() => {
  const room = z.object({
    name: z
      .string()
      .trim()
      .min(1, t("rooms.give_your_room_a_name"))
      .max(80, t("common.keep_it_under_80_characters")),
    currencies: z.array(z.enum(CURRENCIES)).min(1, t("rooms.pick_at_least_one_currency")),
  });

  if (step.value === 0) return room.pick({ name: true });
  if (step.value === 1) return room.pick({ currencies: true });
  return room;
});

watch(open, (isOpen) => {
  if (!isOpen) return;
  step.value = 0;
  state.name = "";
  state.currencies = [...CURRENCIES];
  createdRoomId.value = undefined;
  submitError.value = "";
});

async function onSubmit() {
  if (step.value < steps.length - 1) {
    step.value++;
    return;
  }

  if (submitting.value) return;
  submitting.value = true;
  submitError.value = "";

  try {
    if (!createdRoomId.value) {
      const result = await $fetch("/api/rooms", {
        method: "POST",
        body: {
          name: state.name.trim(),
          usdEnabled: state.currencies.includes("USD"),
          khrEnabled: state.currencies.includes("KHR"),
        },
      });
      if (!isSuccessResponse(result)) throw new Error(result.status.message);
      createdRoomId.value = result.data.id;
      lastRoomId.value = result.data.id;
    }

    await Promise.all([fetchSession({ force: true }), refresh()]);
    await navigateTo(`/rooms/${createdRoomId.value}/dashboard`);
    open.value = false;
  } catch (error) {
    submitError.value = getErrorMessage(error, t("rooms.could_not_create_this_room"));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('rooms.create_room')"
    :dismissible="!submitting"
    :close="{ disabled: submitting }"
    fullscreen
    :ui="{
      content: 'z-50 divide-y-0',
      header: 'relative min-h-14 shrink-0 justify-center px-16 py-0',
      body: 'min-h-0 overscroll-contain px-5 py-6',
      close: 'inset-e-2 top-1/2 size-11 -translate-y-1/2 justify-center',
      footer: 'shrink-0 px-5 py-4',
    }"
  >
    <template #actions>
      <UButton
        v-if="step > 0"
        icon="i-lucide-arrow-left"
        :aria-label="$t('common.back')"
        color="neutral"
        variant="ghost"
        class="absolute inset-s-2 top-1/2 size-11 -translate-y-1/2 justify-center"
        :disabled="submitting || !!createdRoomId"
        @click="step--"
      />
    </template>

    <template #body>
      <div class="space-y-6">
        <div
          class="flex gap-1.5"
          :aria-label="$t('onboarding.progress', { step: step + 1, total: steps.length })"
          role="img"
        >
          <span
            v-for="(item, index) in steps"
            :key="item.title"
            class="h-1.5 flex-1 rounded-full"
            :class="index <= step ? 'bg-primary' : 'bg-elevated'"
          />
        </div>

        <div class="space-y-2">
          <h2 class="font-serif text-3xl font-bold text-highlighted">
            {{ $t(currentStep.title) }}
          </h2>
          <p v-if="step === 1" class="text-sm text-muted">
            {{ $t("rooms.separate_currency_ledgers") }}
          </p>
        </div>

        <UForm
          :id="formId"
          :key="step"
          :schema="schema"
          :state="state"
          class="space-y-4"
          @submit="onSubmit"
        >
          <UFormField v-if="step === 0" :label="$t('rooms.room_name')" name="name">
            <UInput
              v-model="state.name"
              :placeholder="$t('rooms.room_name_example')"
              size="lg"
              class="w-full"
              :ui="{ base: 'min-h-12' }"
            />
          </UFormField>

          <UFormField v-else-if="step === 1" name="currencies">
            <UCheckboxGroup
              v-model="state.currencies"
              :items="currencyItems"
              :legend="$t('rooms.currencies')"
              variant="card"
              indicator="end"
              size="lg"
              :ui="{
                fieldset: 'gap-3',
                legend: 'sr-only',
                item: 'items-center has-data-[state=checked]:border-default has-data-[state=checked]:bg-default',
                label: 'font-semibold text-highlighted',
              }"
            />
          </UFormField>

          <dl v-else class="divide-y divide-default rounded-lg border border-default px-4">
            <div class="py-3">
              <dt class="text-sm font-semibold text-muted">{{ $t("rooms.room_name") }}</dt>
              <dd class="wrap-anywhere text-highlighted">{{ state.name.trim() }}</dd>
            </div>
            <div class="py-3">
              <dt class="text-sm font-semibold text-muted">{{ $t("rooms.currencies") }}</dt>
              <dd class="text-highlighted">{{ state.currencies.join(" + ") }}</dd>
            </div>
            <div class="py-3">
              <dt class="text-sm font-semibold text-muted">{{ $t("rooms.starter_categories") }}</dt>
              <dd class="text-highlighted">Rent, Utilities, Food, Supplies</dd>
            </div>
          </dl>

          <UAlert v-if="submitError" :title="submitError" color="error" variant="subtle" />
        </UForm>
      </div>
    </template>

    <template #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t(currentStep.action)"
        :loading="submitting"
        size="lg"
        block
        class="min-h-13"
      />
    </template>
  </UModal>
</template>
