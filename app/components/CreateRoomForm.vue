<script setup lang="ts">
import * as z from "zod";

const { t } = useI18n();

const open = defineModel<boolean>("open", { default: false });

const { user, fetchSession } = useUserSession();
const { refresh } = useRoomMemberships();
const lastRoomId = useLastRoomId();
const toast = useToast();

const schema = z.object({
  name: z
    .string(t("rooms.give_your_room_a_name"))
    .trim()
    .min(1, t("rooms.give_your_room_a_name"))
    .max(80, t("common.keep_it_under_80_characters")),
  currencies: z
    .array(z.enum(["USD", "KHR"], t("common.choose_usd_or_khr")), t("rooms.pick_at_least_one_currency"))
    .min(1, t("rooms.pick_at_least_one_currency")),
});

type Schema = z.output<typeof schema>;

const state = reactive<Schema>({
  name: "",
  currencies: ["USD", "KHR"],
});

const steps = [
  {
    icon: "i-lucide-house",
    title: t("common.name"),
    description: t("rooms.name_your_room"),
    value: "name" as const,
    slot: "name" as const,
  },
  {
    icon: "i-lucide-coins",
    title: t("rooms.currencies"),
    description: "USD / KHR",
    value: "currencies" as const,
    slot: "currencies" as const,
  },
  {
    icon: "i-lucide-check",
    title: t("rooms.review"),
    description: t("rooms.create_your_room"),
    value: "review" as const,
    slot: "review" as const,
  },
];

type StepValue = (typeof steps)[number]["value"];

const currentStep = ref<StepValue>("name");
const stepper = useTemplateRef("stepper");
const form = useTemplateRef("form");
const submitting = ref(false);
const roomId = ref<string | null>(null);

const roomCreated = computed(() => roomId.value !== null);

const seededCategories = ["Rent", "Utilities", "Food", "Supplies"];

const currencyItems = [
  {
    label: "USD",
    description: "US Dollar. Rent and utilities.",
    value: "USD",
  },
  {
    label: "KHR",
    description: "Cambodian Riel. Markets, food, and local bills.",
    value: "KHR",
  },
];

const overlayTitle = "Create a household";

const overlayDescription = computed(() => {
  switch (currentStep.value) {
    case "name":
      return "What do you call your home?";
    case "currencies":
      return "USD and KHR stay as parallel ledgers. No conversion.";
    case "review":
      return "Check these details, then create the room.";
    default:
      return "";
  }
});

const continueLabel = computed(() => {
  if (currentStep.value === "currencies") return "Continue to review";
  if (currentStep.value === "review") return "Create room";
  return "Continue";
});

const stepFields: Partial<Record<StepValue, (keyof Schema)[]>> = {
  name: ["name"],
  currencies: ["currencies"],
};

function reset() {
  state.name = "";
  state.currencies = ["USD", "KHR"];
  currentStep.value = "name";
  roomId.value = null;
  submitting.value = false;
}

watch(open, (isOpen) => {
  if (isOpen) reset();
});

async function createRoom() {
  if (submitting.value) return false;
  if (roomCreated.value) return true;
  submitting.value = true;
  try {
    const res = await $fetch("/api/rooms", {
      method: "POST",
      body: {
        name: state.name.trim(),
        usdEnabled: state.currencies.includes("USD"),
        khrEnabled: state.currencies.includes("KHR"),
      },
    });
    if (!isSuccessResponse(res)) throw new Error(res.status.message);
    roomId.value = res.data!.id;
    lastRoomId.value = roomId.value;
    await Promise.all([fetchSession({ force: true }), refresh()]);
    return true;
  } catch (e) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      description: getErrorMessage(e, "Could not create this room."),
    });
    return false;
  } finally {
    submitting.value = false;
  }
}

async function goToRoom() {
  const id = roomId.value;
  if (!id) return;
  lastRoomId.value = id;
  await navigateTo(`/rooms/${id}/dashboard`);
}

async function goNext() {
  if (currentStep.value === "review") {
    if (await createRoom()) await goToRoom();
    return;
  }

  const fields = stepFields[currentStep.value];
  if (fields?.length) {
    const ok = await form.value?.validate({ name: fields, silent: true });
    if (!ok) return;
  }

  if (stepper.value?.hasNext) stepper.value.next();
}
</script>

<template>
  <Panel
    v-model:open="open"
    :title="overlayTitle"
    :description="overlayDescription"
    :modal="{ scrollable: true, ui: { content: 'max-w-2xl' } }"
  >
    <slot />

    <template #body>
      <UForm ref="form" :schema="schema" :state="state">
        <UStepper ref="stepper" v-model="currentStep" :items="steps" disabled size="sm">
          <template #name>
            <div class="space-y-4">
              <p class="text-sm text-muted">{{ $t("rooms.welcome") }} {{ user?.name ?? "there" }}.</p>
              <UFormField :label="$t('rooms.what_do_you_call_your_home')" name="name" required>
                <UInput
                  v-model="state.name"
                  size="lg"
                  placeholder="Apartment 4B"
                  autofocus
                  :ui="{ root: 'w-full' }"
                />
              </UFormField>
            </div>
          </template>

          <template #currencies>
            <div class="space-y-5">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm font-medium text-default">
                    {{ $t("rooms.what_do_you_call_your_home") }}
                  </p>
                  <UBadge
                    v-if="state.name.trim()"
                    icon="i-lucide-check"
                    :label="$t('rooms.saved')"
                    color="neutral"
                    variant="subtle"
                    size="sm"
                  />
                </div>
                <UInput :model-value="state.name" size="lg" disabled :ui="{ root: 'w-full' }" />
              </div>

              <UFormField :label="$t('rooms.active_currencies')" name="currencies" required>
                <UCheckboxGroup v-model="state.currencies" :items="currencyItems" variant="card" />
              </UFormField>

              <UCard variant="subtle">
                <div class="flex items-center justify-between gap-3">
                  <p class="text-sm font-semibold text-highlighted">
                    {{ $t("rooms.auto_seeded_categories") }}
                  </p>
                  <UBadge :label="$t('rooms.default')" color="neutral" variant="subtle" size="sm" />
                </div>
                <div class="mt-3 flex flex-wrap gap-1.5">
                  <UBadge
                    v-for="name in seededCategories"
                    :key="name"
                    :label="name"
                    color="neutral"
                    variant="outline"
                  />
                </div>
              </UCard>
            </div>
          </template>

          <template #review>
            <UCard variant="subtle" :ui="{ body: 'divide-y divide-default p-0 sm:p-0' }">
              <div class="flex items-center justify-between gap-3 px-4 py-3">
                <span class="text-sm text-muted">{{ $t("common.name") }}</span>
                <span class="text-right text-sm font-medium text-highlighted">
                  {{ state.name || "—" }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-3 px-4 py-3">
                <span class="text-sm text-muted">{{ $t("rooms.currencies") }}</span>
                <div v-if="state.currencies.length" class="flex flex-wrap justify-end gap-1.5">
                  <UBadge
                    v-for="c in state.currencies"
                    :key="c"
                    color="neutral"
                    variant="subtle"
                    :label="c"
                    class="font-sans"
                  />
                </div>
                <span v-else class="text-sm text-dimmed">—</span>
              </div>
              <div class="flex items-start justify-between gap-3 px-4 py-3">
                <span class="text-sm text-muted">{{ $t("common.categories") }}</span>
                <span class="text-right text-sm text-toned">
                  {{ seededCategories.join(" · ") }}
                </span>
              </div>
            </UCard>
          </template>
        </UStepper>
      </UForm>
    </template>

    <template #footer>
      <div
        class="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <UButton
          v-if="stepper?.hasPrev"
          icon="i-lucide-arrow-left"
          :label="$t('common.back')"
          color="neutral"
          variant="ghost"
          :disabled="roomCreated || submitting"
          class="justify-center"
          @click="stepper?.prev()"
        />

        <UButton
          :label="continueLabel"
          trailing-icon="i-lucide-arrow-right"
          :loading="submitting"
          class="justify-center sm:ml-auto sm:w-auto"
          @click="goNext"
        />
      </div>
    </template>
  </Panel>
</template>
