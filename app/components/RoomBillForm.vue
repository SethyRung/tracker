<script setup lang="ts">
import { CalendarDate, parseAbsolute, today } from "@internationalized/date";
import { z } from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const { t, locale } = useI18n();

interface Category {
  id: string;
  name: string;
  recurringType?: CategoryRecurringType;
}

interface Entry {
  id: string;
  notes: string | null;
  currency: string;
  amountMinor: number;
  date: string;
  paidByMembershipId: string;
  categoryId: string | null;
  templateId?: string | null;
  splitEqually?: boolean;
  weights: Array<BillShare>;
}

interface RoomBillFormProps {
  roomId: string;
  members: Array<RoomFormMember>;
  formerAttendees?: Array<{ id: string; joinedAt: string }>;
  categories: Array<Category>;
  blockedCategoryIds?: Array<string>;
  blockedCategoryMonth?: string;
  initialDate?: string;
  entry?: Entry | null;
  loading?: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void | Promise<void>;
  monthClosed?: boolean;
  prefill?: { currency: Currency; amountMinor: number } | null;
}

const props = withDefaults(defineProps<RoomBillFormProps>(), { blockedCategoryIds: () => [] });
const emit = defineEmits<{ refresh: [] }>();
const open = defineModel<boolean>("open", { default: false });

const toast = useToast();
const { user } = useUserSession();
const { rooms, currentRoom } = useRoomMemberships();
const formId = useId();

const isEdit = computed(() => !!props.entry?.id);
const isMaterialized = computed(() => !!props.entry?.templateId);
const room = computed(
  () => rooms.value.find((item) => item.id === props.roomId) ?? currentRoom.value,
);
const memberById = computed(() => new Map(props.members.map((member) => [member.id, member])));
const splitMembers = computed(() => {
  const savedIds = new Set(props.entry?.weights.map(({ membershipId }) => membershipId));
  const former = (props.formerAttendees ?? [])
    .filter(({ id }) => savedIds.has(id) && !memberById.value.has(id))
    .map((member) => ({
      ...member,
      userId: null,
      nickname: null,
      userName: t("common.former_roommate"),
    }));
  return [...props.members, ...former];
});

const schema = computed(() =>
  z.object({
    description: z
      .string(t("entries.enter_a_description"))
      .max(500, t("entries.description_must_be_at_most_500_characters"))
      .optional(),
    amountMajor: z
      .number(t("common.enter_a_valid_amount"))
      .positive(t("common.amount_must_be_greater_than_0")),
    currency: z.enum(["USD", "KHR"], t("common.choose_usd_or_khr")),
    date: z
      .string(t("entries.pick_a_date"))
      .min(1, t("entries.pick_a_date"))
      .refine((d) => !Number.isNaN(new Date(d).getTime()), t("entries.enter_a_valid_date"))
      .refine(
        (d) => new Date(d).getTime() <= Date.now(),
        t("entries.date_cannot_be_in_the_future"),
      ),
    categoryId: z.string(t("entries.pick_a_category")).min(1, t("entries.pick_a_category")),
    paidByMembershipId: z.string(t("common.pick_who_pays")).min(1, t("common.pick_who_pays")),
    attendees: z
      .array(z.string(t("common.choose_a_roommate")), t("entries.pick_at_least_one_roommate"))
      .min(1, t("entries.pick_at_least_one_roommate")),
  }),
);

type Schema = z.output<typeof schema.value>;

const state = reactive<Partial<Schema>>({
  amountMajor: 0,
  currency: "USD",
  date: new Date().toISOString(),
  attendees: [],
});

const hydrating = ref(false);
const submitting = ref(false);
const resetting = ref(false);

function toCalendarDate(iso: string) {
  const zoned = parseAbsolute(iso, PHNOM_PENH_TZ);
  return new CalendarDate(zoned.year, zoned.month, zoned.day);
}

function toDateIso(value: CalendarDate) {
  return value.toDate(PHNOM_PENH_TZ).toISOString();
}

const maxDate = today(PHNOM_PENH_TZ);
const dateValue = computed({
  get: () => (state.date ? toCalendarDate(state.date) : undefined),
  set: (value) => {
    state.date =
      value && "year" in value
        ? toDateIso(new CalendarDate(value.year, value.month, value.day))
        : "";
  },
});

function formatDateLabel(iso?: string) {
  return iso ? toDayJS(iso).locale(locale.value).format("MMM D, YYYY") : t("entries.pick_a_date");
}

function isYou(member: RoomFormMember) {
  return member.userId === user.value?.id;
}

function memberTitle(member: RoomFormMember) {
  return isYou(member)
    ? `${getMemberDisplayName(member)} ${t("common.you_2")}`
    : getMemberDisplayName(member);
}

const memberItems = computed(() =>
  props.members.map((member) => ({
    label: memberTitle(member),
    value: member.id,
    avatar: { text: payerInitials(getMemberDisplayName(member)), size: "2xs" as const },
  })),
);

const selectedPayer = computed(() =>
  state.paidByMembershipId ? memberById.value.get(state.paidByMembershipId) : undefined,
);

const enabledCurrencies = computed<Array<Currency>>(() => {
  const current = room.value;
  const enabled: Array<Currency> = [];
  if (!current || current.usdEnabled) {
    enabled.push("USD");
  }
  if (!current || current.khrEnabled) {
    enabled.push("KHR");
  }
  return enabled.length ? enabled : ["USD", "KHR"];
});

const currencyChoices = computed(() =>
  state.currency && !enabledCurrencies.value.includes(state.currency)
    ? [...enabledCurrencies.value, state.currency]
    : enabledCurrencies.value,
);

const currencyItems = computed(() =>
  currencyChoices.value.map((currency) => ({
    label: currency,
    value: currency,
    disabled: isEdit.value,
  })),
);

const activeCurrency = computed<Currency>(() => state.currency ?? "USD");

function defaultCurrency(): Currency {
  return enabledCurrencies.value.includes("USD") ? "USD" : "KHR";
}

const currencySymbol = computed(() => (activeCurrency.value === "KHR" ? "៛" : "$"));
const amountStep = computed(() => (activeCurrency.value === "KHR" ? 1 : 0.01));
const ledgerNote = computed(() =>
  enabledCurrencies.value.length > 1
    ? t("entries.tracked_in_separate_ledger", {
        currency: activeCurrency.value,
        other: activeCurrency.value === "USD" ? "KHR" : "USD",
      })
    : t("entries.independent_currency_ledger", { currency: activeCurrency.value }),
);

const displayCategories = computed(() => {
  const blocked = new Set(
    state.date && monthKey(new Date(state.date)) === props.blockedCategoryMonth
      ? props.blockedCategoryIds
      : [],
  );
  return props.categories.filter(
    (category) =>
      category.id === props.entry?.categoryId ||
      (category.recurringType !== "recurring" &&
        !(category.recurringType === "once" && blocked.has(category.id))),
  );
});

watch(displayCategories, (categories) => {
  if (state.categoryId && !categories.some((category) => category.id === state.categoryId)) {
    state.categoryId = undefined;
  }
});

const title = computed(() => (isEdit.value ? t("entries.edit_bill") : t("common.add_bill")));

function joinedTime(membershipId: string) {
  const raw = splitMembers.value.find(({ id }) => id === membershipId)?.joinedAt;
  return raw ? new Date(raw).getTime() : Number.NaN;
}

const {
  shareState,
  shareValue,
  setShare,
  enableCustomSplit,
  loadShares,
  resetShares,
  splitEqually,
  equalShareLabel,
  splitWeights,
} = useBillShares(
  () => state.attendees ?? [],
  () => activeCurrency.value,
  () => state.amountMajor,
);

const splitModeItems = computed(() => [
  { label: t("common.equal"), value: "equal" },
  { label: t("common.custom"), value: "custom" },
]);

function setSplitMode(mode: unknown) {
  if (mode === "equal") {
    resetShares();
  } else if (mode === "custom") {
    enableCustomSplit();
  }
}

watch(activeCurrency, () => {
  if (!hydrating.value) {
    resetShares();
  }
});

function defaultPayerId() {
  return props.members.find((member) => isYou(member))?.id ?? props.members[0]?.id;
}

function isAttendee(id: string) {
  return state.attendees?.includes(id) ?? false;
}

function setIncluded(membershipId: string, value: boolean | "indeterminate") {
  const selected = new Set(state.attendees ?? []);
  if (value === true) {
    selected.add(membershipId);
  } else {
    selected.delete(membershipId);
  }
  state.attendees = splitMembers.value.map((member) => member.id).filter((id) => selected.has(id));
}

function hydrate(apply: () => void) {
  hydrating.value = true;
  apply();
  nextTick(() => {
    hydrating.value = false;
  });
}

function reset() {
  hydrate(() => {
    const prefill = !props.entry ? props.prefill : null;
    const prefillCurrency =
      prefill &&
      ((prefill.currency === "USD" && room.value?.usdEnabled) ||
        (prefill.currency === "KHR" && room.value?.khrEnabled))
        ? prefill.currency
        : defaultCurrency();

    state.description = undefined;
    state.currency = prefillCurrency;
    state.amountMajor = prefill ? toAmountMajor(prefillCurrency, prefill.amountMinor) : 0;
    state.date = props.initialDate ?? toDateIso(today(PHNOM_PENH_TZ));
    state.categoryId = undefined;
    state.paidByMembershipId = defaultPayerId();
    state.attendees = props.members.map((member) => member.id);
    resetShares();
  });
}

function populate(entry: Entry) {
  hydrate(() => {
    state.description = entry.notes ?? undefined;
    state.currency = entry.currency as Schema["currency"];
    state.amountMajor = toAmountMajor(entry.currency as Currency, entry.amountMinor);
    state.date = entry.date ? toDateIso(toCalendarDate(new Date(entry.date).toISOString())) : "";
    state.paidByMembershipId = entry.paidByMembershipId;
    state.categoryId = entry.categoryId ?? undefined;
    state.attendees = entry.weights.map(({ membershipId }) => membershipId);
    loadShares(entry, joinedTime);
  });
}

function canAutofill() {
  return open.value && !hydrating.value && !isEdit.value;
}

watch(
  open,
  async (value) => {
    if (!value) {
      reset();
      return;
    }
    await nextTick();
    if (props.entry) {
      populate(props.entry);
    } else {
      reset();
    }
  },
  { immediate: true },
);

watch(
  () => props.members,
  (list) => {
    if (!canAutofill()) {
      return;
    }
    if (list.length && !state.attendees?.length) {
      state.attendees = list.map((member) => member.id);
    }
    if (!state.paidByMembershipId) {
      state.paidByMembershipId = defaultPayerId();
    }
  },
);

watch(
  () => props.loading,
  (loading, wasLoading) => {
    if (wasLoading && !loading && open.value && !isEdit.value && !props.loadError) {
      reset();
    }
  },
);

watch(
  [open, () => props.loadError, () => props.monthClosed],
  ([isOpen, loadError, monthClosed]) => {
    if (!isOpen || import.meta.server || (!loadError && !monthClosed)) {
      return;
    }
    open.value = false;
    if (loadError) {
      toast.add({
        title: t("entries.could_not_load_bill_form"),
        description: t("common.your_room_data_is_unavailable_please_try_again"),
        color: "error",
        icon: "i-lucide-circle-alert",
        duration: 0,
        actions: [
          {
            label: t("common.try_again"),
            onClick:
              props.onRetryLoad ??
              (async () => {
                emit("refresh");
                await nextTick();
                open.value = true;
              }),
          },
        ],
      });
    } else {
      toast.add({
        title: t("common.month_closed"),
        description: t("entries.bills_cannot_be_added_to_a_closed_month"),
        color: "warning",
        icon: "i-lucide-lock",
      });
    }
  },
  { immediate: true },
);

watch(enabledCurrencies, (items) => {
  if (!canAutofill() || (state.currency && items.includes(state.currency))) {
    return;
  }
  state.currency = defaultCurrency();
});

function showError(error: unknown, fallback: string) {
  toast.add({
    icon: "i-lucide-circle-x",
    title: t("common.error"),
    description: getErrorMessage(error, fallback),
  });
}

async function onSubmit(event: FormSubmitEvent<Schema>) {
  if (!props.roomId || submitting.value || props.loading || props.loadError || props.monthClosed) {
    return;
  }
  if (!shareState.value.valid) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.shares_must_match_bill"),
      description: shareState.value.label,
    });
    return;
  }

  const { data } = event;
  const payload = {
    categoryId: data.categoryId || null,
    amountMinor: toAmountMinor(data.currency, data.amountMajor),
    date: data.date,
    paidByMembershipId: data.paidByMembershipId,
    notes: data.description || null,
    splitEqually: splitEqually.value,
    weights: splitWeights(),
  };

  submitting.value = true;
  try {
    const entry = props.entry;
    const editing = !!entry && isEdit.value;
    const res = await $fetch<ApiResponse<unknown>>(
      editing
        ? `/api/rooms/${props.roomId}/entries/${entry.id}`
        : `/api/rooms/${props.roomId}/entries`,
      {
        method: editing ? "PATCH" : "POST",
        body: editing ? payload : { ...payload, currency: data.currency },
      },
    );
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }

    open.value = false;
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("common.saved"),
      color: "success",
    });
    emit("refresh");
  } catch (error) {
    showError(error, t("common.could_not_save"));
  } finally {
    submitting.value = false;
  }
}

async function resetToTemplate() {
  const entry = props.entry;
  if (!entry?.id || !entry.templateId || resetting.value) {
    return;
  }
  resetting.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.roomId}/entries/${entry.id}/reset-to-template`, {
      method: "POST",
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    populate(res.data);
    toast.add({
      icon: "i-lucide-rotate-ccw",
      title: t("entries.reset_to_template"),
      color: "success",
    });
    emit("refresh");
  } catch (error) {
    showError(error, t("entries.could_not_reset_entry"));
  } finally {
    resetting.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :dismissible="!submitting"
    close-icon="i-lucide-chevron-left"
    :close="{ disabled: submitting }"
    :ui="fullscreenSlideoverUi"
  >
    <slot />

    <template #body>
      <div v-if="loading" class="mx-auto max-w-xl space-y-5">
        <USkeleton v-for="index in 4" :key="index" class="h-14 rounded-lg" />
      </div>
      <UTheme
        v-else-if="!loadError && !monthClosed"
        :props="{
          button: {
            size: 'lg',
          },
          formField: {
            ui: {
              label: 'text-sm font-semibold text-highlighted',
            },
          },
          input: {
            size: 'lg',
            ui: { root: 'w-full', base: 'min-h-11' },
          },
          select: {
            size: 'lg',
            ui: {
              base: 'min-h-11 w-full',
            },
          },
          tabs: {
            size: 'lg',
          },
        }"
      >
        <UForm
          :id="formId"
          :schema="schema"
          :state="state"
          class="mx-auto max-w-xl space-y-5"
          @submit="onSubmit"
        >
          <UAlert
            v-if="isMaterialized"
            icon="i-lucide-repeat"
            :title="$t('entries.auto_posted_from_a_recurring_template')"
            :description="
              $t('entries.your_edits_apply_to_this_entry_only_and_won_t_change_the_template_futu')
            "
            variant="subtle"
            :actions="[
              {
                icon: 'i-lucide-rotate-ccw',
                label: $t('entries.reset_to_template'),
                variant: 'soft',
                loading: resetting,
                onClick: resetToTemplate,
              },
            ]"
          />

          <UFormField :label="$t('common.amount_currency')" name="amountMajor" required>
            <div class="flex items-center gap-2">
              <UInput
                v-model="state.amountMajor"
                type="number"
                min="0"
                :step="amountStep"
                :inputmode="activeCurrency === 'KHR' ? 'numeric' : 'decimal'"
                :placeholder="activeCurrency === 'KHR' ? '0' : '0.00'"
              >
                <template #leading>
                  <span class="font-sans text-sm text-highlighted">
                    {{ currencySymbol }}
                  </span>
                </template>
              </UInput>

              <UTabs
                v-if="currencyItems.length > 1"
                v-model="state.currency"
                :items="currencyItems"
                :content="false"
                color="primary"
                variant="pill"
                class="shrink-0"
                :ui="{
                  list: 'min-h-11 bg-default ring-1 ring-inset ring-accented',
                  indicator: 'bg-primary/10 shadow-none',
                  trigger: 'min-w-11 data-[state=active]:text-primary',
                  label: 'font-semibold',
                }"
              />
            </div>

            <p class="mt-1.5 font-sans text-xs text-muted">
              {{ ledgerNote }}
            </p>
          </UFormField>

          <UFormField
            :label="$t('entries.description')"
            name="description"
            :hint="$t('common.optional')"
          >
            <UInput
              v-model="state.description"
              :placeholder="$t('entries.what_was_this_expense_for')"
            />
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField :label="$t('entries.date')" name="date" required>
              <UPopover>
                <UButton
                  icon="i-lucide-calendar"
                  :label="formatDateLabel(state.date)"
                  color="neutral"
                  variant="outline"
                  class="min-h-11 w-full"
                />
                <template #content="{ close }">
                  <UCalendar
                    v-model="dateValue"
                    prevent-deselect
                    :week-starts-on="1"
                    :max-value="maxDate"
                    @update:model-value="close"
                  />
                </template>
              </UPopover>
            </UFormField>

            <UFormField :label="$t('common.paid_by')" name="paidByMembershipId" required>
              <USelect
                v-model="state.paidByMembershipId"
                :items="memberItems"
                :avatar="{
                  src: selectedPayer?.avatarUrl || undefined,
                  text: selectedPayer ? payerInitials(getMemberDisplayName(selectedPayer)) : '',
                  loading: 'lazy',
                  size: '2xs',
                }"
              />
            </UFormField>
          </div>

          <UFormField :label="$t('common.category')" name="categoryId" required>
            <p v-if="!displayCategories.length" class="text-sm text-muted">
              {{
                $t(
                  categories.length
                    ? "entries.no_categories_available"
                    : "entries.no_categories_yet",
                )
              }}
            </p>
            <div v-else class="no-scrollbar flex gap-2 overflow-x-auto py-0.5">
              <UButton
                v-for="category in displayCategories"
                :key="category.id"
                :icon="categoryIcon(category.name)"
                :label="category.name"
                size="sm"
                class="min-h-9 shrink-0 rounded-full px-3"
                :color="state.categoryId === category.id ? 'primary' : 'neutral'"
                :variant="state.categoryId === category.id ? 'soft' : 'outline'"
                @click="state.categoryId = category.id"
              />
            </div>
          </UFormField>

          <div class="space-y-2.5 border-t border-default pt-4">
            <div class="flex items-center justify-between gap-2">
              <p class="font-sans text-sm font-semibold text-highlighted">
                {{ $t("common.split_with_roommates") }}
              </p>
              <UToggleGroup
                :model-value="splitEqually ? 'equal' : 'custom'"
                :items="splitModeItems"
                :disabled="!state.attendees?.length"
                size="xs"
                @update:model-value="setSplitMode"
              />
            </div>

            <UFormField name="attendees">
              <p v-if="splitMembers.length === 0" class="text-sm text-muted">
                {{ $t("common.no_members_yet") }}
              </p>
              <ul v-else class="space-y-2">
                <li
                  v-for="member in splitMembers"
                  :key="member.id"
                  class="flex items-center justify-between gap-2 rounded-lg border border-default bg-default px-3 py-2.5"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <UCheckbox
                      :model-value="isAttendee(member.id)"
                      @update:model-value="setIncluded(member.id, $event)"
                    />

                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-highlighted">
                        {{ getMemberDisplayName(member) }}
                        <span v-if="isYou(member)" class="font-sans font-normal text-dimmed">
                          {{ $t("common.you_2") }}
                        </span>
                      </p>
                    </div>
                  </div>

                  <span v-if="!isAttendee(member.id)" class="text-xs text-dimmed">
                    {{ $t("entries.excluded") }}
                  </span>
                  <span
                    v-else-if="splitEqually"
                    class="shrink-0 text-sm font-semibold text-highlighted tabular-nums"
                  >
                    {{ equalShareLabel }}
                  </span>
                  <div v-else class="flex shrink-0 items-center gap-1.5">
                    <span class="font-sans text-xs text-dimmed">{{ currencySymbol }}</span>
                    <UInput
                      type="number"
                      min="0"
                      :step="amountStep"
                      :inputmode="activeCurrency === 'KHR' ? 'numeric' : 'decimal'"
                      :aria-label="getMemberDisplayName(member)"
                      :model-value="shareValue(member.id)"
                      :ui="{
                        root: 'w-24',
                        base: 'min-h-11 text-end font-semibold tabular-nums',
                      }"
                      @update:model-value="setShare(member.id, $event)"
                    />
                  </div>
                </li>
              </ul>

              <p
                class="mt-2.5 flex flex-wrap items-center gap-1.5 pt-0.5 text-xs font-medium"
                :class="shareState.valid ? 'text-success' : 'text-error'"
              >
                <UIcon :name="shareState.icon" class="size-4" />
                {{ shareState.label }}
                <span v-if="!shareState.valid">{{ $t("common.shares_must_match_bill") }}</span>
              </p>
            </UFormField>
          </div>
        </UForm>
      </UTheme>
    </template>

    <template v-if="!loading && !loadError && !monthClosed" #footer>
      <UButton
        type="submit"
        :form="formId"
        :label="$t('common.save')"
        :loading="submitting"
        :disabled="!shareState.valid"
        size="lg"
        block
        class="mx-auto min-h-12 max-w-xl"
      />
    </template>
  </USlideover>
</template>
