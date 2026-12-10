<script setup lang="ts">
import type { ToggleGroupItem } from "@nuxt/ui";
import { CURRENCIES } from "#shared/types/money";
import type { Currency } from "#shared/types/money";
import {
  calculateQuickSplit,
  DEFAULT_KHR_PER_USD,
  EXCHANGE_RATE_PRESETS,
  EXTRA_PERCENT_PRESETS,
} from "#shared/utils/quick-split";

const props = defineProps<{
  room: { id: string; usdEnabled: boolean; khrEnabled: boolean };
  memberCount: number;
  monthClosed?: boolean;
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{
  logBill: [prefill: { currency: Currency; amountMinor: number }];
}>();

interface QuickSplitDraft {
  currency: Currency;
  amountInput: string;
  people: number;
  peopleTouched: boolean;
  extraPercent: number;
  pendingReset: boolean;
}

function createDefaultDraft(): QuickSplitDraft {
  return {
    currency: props.room.usdEnabled ? "USD" : "KHR",
    amountInput: "",
    people: Math.max(1, props.memberCount),
    peopleTouched: false,
    extraPercent: 0,
    pendingReset: false,
  };
}

const draft = useState<QuickSplitDraft>(`quick-split-${props.room.id}`, createDefaultDraft);
const rateKhrPerUsd = useLocalStorage("tracker:khr-rate", DEFAULT_KHR_PER_USD);

const currencyItems: Array<ToggleGroupItem> = CURRENCIES.map((code) => ({
  label: code,
  value: code,
}));

const extraPercentItems: Array<ToggleGroupItem> = EXTRA_PERCENT_PRESETS.map((pct) => ({
  label: `${pct}%`,
  value: String(pct),
}));

const ratePresetItems: Array<ToggleGroupItem> = EXCHANGE_RATE_PRESETS.map((preset) => ({
  label: preset.toLocaleString("en-US"),
  value: String(preset),
}));

const currencyModel = computed<string>({
  get: () => draft.value.currency,
  set: (value) => {
    if (value === "USD" || value === "KHR") {
      selectCurrency(value);
    }
  },
});

const extraPercentModel = computed<string>({
  get: () => String(draft.value.extraPercent),
  set: (value) => {
    const parsed = Number(value);
    draft.value.extraPercent = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  },
});

const ratePresetModel = computed<string | undefined>({
  get: () =>
    EXCHANGE_RATE_PRESETS.some((preset) => preset === effectiveRate.value)
      ? String(effectiveRate.value)
      : undefined,
  set: (value) => {
    if (value === undefined) {
      return;
    }
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 100) {
      rateKhrPerUsd.value = parsed;
    }
  },
});

watch(
  open,
  (isOpen, wasOpen) => {
    if (isOpen && draft.value.pendingReset) {
      draft.value = createDefaultDraft();
    } else if (!isOpen && wasOpen) {
      draft.value.pendingReset = true;
    }
  },
  { immediate: true },
);

watch(
  () => props.memberCount,
  (count) => {
    if (!draft.value.peopleTouched && count > 0) {
      draft.value.people = count;
    }
  },
);

const effectiveRate = computed(() => {
  const rate = Number(rateKhrPerUsd.value);
  return Number.isFinite(rate) && rate >= 100 ? Math.round(rate) : DEFAULT_KHR_PER_USD;
});

const baseAmountMinor = computed(() => {
  const parsed = Number(draft.value.amountInput);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return toAmountMinor(draft.value.currency, parsed);
});

const split = computed(() =>
  calculateQuickSplit({
    amountMinor: baseAmountMinor.value,
    currency: draft.value.currency,
    people: draft.value.people,
    extraPercent: draft.value.extraPercent,
    rateKhrPerUsd: effectiveRate.value,
  }),
);

function isRoomCurrencyEnabled(targetCurrency: Currency) {
  return targetCurrency === "USD" ? props.room.usdEnabled : props.room.khrEnabled;
}

const primaryTarget = computed(() => {
  if (isRoomCurrencyEnabled(draft.value.currency)) {
    return { currency: draft.value.currency, amountMinor: split.value.totalMinor };
  }
  if (isRoomCurrencyEnabled(split.value.convertedTotal.currency)) {
    return split.value.convertedTotal;
  }
  return null;
});

const secondaryTarget = computed(() => {
  if (
    !props.room.usdEnabled ||
    !props.room.khrEnabled ||
    !primaryTarget.value ||
    split.value.convertedTotal.amountMinor <= 0
  ) {
    return null;
  }
  return split.value.convertedTotal;
});

const primaryTotalLabel = computed(() =>
  formatMoney({ amount_minor: split.value.totalMinor, currency: draft.value.currency }),
);
const convertedTotalLabel = computed(() =>
  formatMoney({
    amount_minor: split.value.convertedTotal.amountMinor,
    currency: split.value.convertedTotal.currency,
  }),
);

function selectCurrency(next: Currency) {
  if (draft.value.currency === next) {
    return;
  }
  draft.value.currency = next;
  draft.value.amountInput = "";
}

function setPeople(next: number) {
  draft.value.peopleTouched = true;
  draft.value.people = Math.max(1, next);
}

function logAsBill(target: { currency: Currency; amountMinor: number }) {
  if (target.amountMinor <= 0 || props.monthClosed) {
    return;
  }
  emit("logBill", target);
}
</script>

<template>
  <ClientOnly>
    <UDrawer
      v-model:open="open"
      :title="$t('dashboard.quick_split')"
      :description="$t('quick_split.subtitle')"
      fixed
      :ui="{
        content: 'rounded-t-2xl max-h-[92dvh]',
        container: 'mx-auto max-w-xl overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]',
        title: 'text-2xl leading-snug font-bold [&:lang(en)]:tracking-tight',
        description: 'mt-1 text-sm leading-relaxed text-pretty',
      }"
    >
      <template #body>
        <div class="space-y-5">
          <div class="rounded-2xl border border-default bg-muted/60 p-4">
            <div class="flex items-baseline justify-between gap-3">
              <span class="text-xs font-medium tracking-wide text-toned uppercase">
                {{ $t("quick_split.per_person", { count: draft.people }) }}
              </span>
              <span class="text-xs text-muted tabular-nums">
                ≈ {{ split.convertedPerPersonLabel }}
              </span>
            </div>

            <p
              class="mt-1 font-serif text-3xl leading-tight font-bold tracking-tight text-highlighted tabular-nums"
            >
              {{ split.perPersonLabel }}
            </p>

            <div
              class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-default pt-2.5 text-xs text-muted tabular-nums"
            >
              <span>{{ $t("quick_split.total_with_amount", { amount: primaryTotalLabel }) }}</span>
              <span>≈ {{ convertedTotalLabel }}</span>
            </div>
          </div>

          <UFormField :label="$t('common.amount')">
            <template #hint>
              <UToggleGroup
                v-model="currencyModel"
                type="single"
                size="sm"
                variant="outline"
                active-variant="solid"
                :items="currencyItems"
                :ui="{ item: 'min-h-11 px-3.5' }"
              />
            </template>

            <UInput
              v-model="draft.amountInput"
              type="number"
              :step="draft.currency === 'USD' ? '0.01' : '100'"
              min="0"
              :inputmode="draft.currency === 'USD' ? 'decimal' : 'numeric'"
              :placeholder="draft.currency === 'USD' ? '0.00' : '0'"
              size="xl"
              class="w-full"
              :ui="{ base: 'min-h-12 text-lg tabular-nums' }"
            />
          </UFormField>

          <div class="flex items-center justify-between gap-3 rounded-xl border border-default p-3">
            <span class="text-sm font-medium text-highlighted">
              {{ $t("quick_split.split_between") }}
            </span>

            <div class="flex items-center gap-2">
              <UButton
                icon="i-lucide-minus"
                color="neutral"
                variant="outline"
                square
                :disabled="draft.people <= 1"
                class="size-11 justify-center"
                @click="setPeople(draft.people - 1)"
              />
              <span
                class="min-w-8 text-center text-base font-semibold text-highlighted tabular-nums"
              >
                {{ draft.people }}
              </span>
              <UButton
                icon="i-lucide-plus"
                color="neutral"
                variant="outline"
                square
                class="size-11 justify-center"
                @click="setPeople(draft.people + 1)"
              />
            </div>
          </div>

          <UFormField :label="$t('quick_split.tax_or_tip')">
            <UToggleGroup
              v-model="extraPercentModel"
              type="single"
              variant="outline"
              active-variant="solid"
              :items="extraPercentItems"
              :ui="{
                root: 'grid w-full grid-cols-4 gap-2',
                item: 'min-h-11 justify-center tabular-nums',
              }"
            />
          </UFormField>

          <UFormField
            :label="$t('quick_split.exchange_rate')"
            :hint="`1 USD = ${effectiveRate.toLocaleString('en-US')} KHR`"
            :ui="{ hint: 'text-xs tabular-nums' }"
          >
            <div class="flex items-center gap-2">
              <UToggleGroup
                v-model="ratePresetModel"
                type="single"
                size="sm"
                variant="outline"
                active-variant="solid"
                :items="ratePresetItems"
                :ui="{
                  root: 'flex-1',
                  item: 'min-h-11 flex-1 justify-center tabular-nums',
                }"
              />

              <UInput
                v-model.number="rateKhrPerUsd"
                type="number"
                inputmode="numeric"
                min="100"
                step="50"
                class="w-24 shrink-0"
                :ui="{ base: 'min-h-11 text-center tabular-nums' }"
              />
            </div>
          </UFormField>

          <div class="space-y-2 pt-1">
            <UButton
              v-if="primaryTarget"
              icon="i-lucide-plus"
              :label="
                $t('quick_split.log_bill_in', {
                  currency: primaryTarget.currency,
                  amount: formatMoney({
                    amount_minor: primaryTarget.amountMinor,
                    currency: primaryTarget.currency,
                  }),
                })
              "
              size="lg"
              block
              :disabled="primaryTarget.amountMinor <= 0 || monthClosed"
              class="min-h-11"
              @click="logAsBill(primaryTarget)"
            />

            <UButton
              v-if="secondaryTarget"
              :label="
                $t('quick_split.log_bill_in', {
                  currency: secondaryTarget.currency,
                  amount: formatMoney({
                    amount_minor: secondaryTarget.amountMinor,
                    currency: secondaryTarget.currency,
                  }),
                })
              "
              color="neutral"
              variant="outline"
              size="lg"
              block
              :disabled="monthClosed"
              class="min-h-11"
              @click="logAsBill(secondaryTarget)"
            />

            <p v-if="monthClosed" class="text-center text-xs text-muted">
              {{ $t("common.month_closed") }}
            </p>
          </div>
        </div>
      </template>
    </UDrawer>
  </ClientOnly>
</template>
