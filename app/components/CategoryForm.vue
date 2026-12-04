<script setup lang="ts">
import { CalendarDate } from "@internationalized/date";
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import { bpsToPercent, percentToBps } from "#shared/types/weight";
import { equalSplitSnapshot } from "#shared/utils/recurring";
import { splitAmount } from "#shared/utils/settle";

const { t, locale } = useI18n();

interface Member {
  id: string;
  userId: string | null;
  nickname: string | null;
  userName: string;
  avatarUrl?: string | null;
  joinedAt?: string | Date | null;
}

interface CategoryTemplate {
  currency: "USD" | "KHR";
  amountMinor: number;
  dayOfMonth: number;
  isActive: boolean;
  paidByMembershipId?: string | null;
  splitEqually?: boolean;
  memberSnapshot: Array<{ membershipId: string; weightBps: number }>;
}

interface Category {
  id: string;
  name: string;
  recurringType: "unlimited" | "once" | "recurring";
  template?: CategoryTemplate | null;
  currentEntryId?: string | null;
}

interface CategoryFormProps {
  roomId: string;
  members: Member[];
  category?: Category | null;
  fullscreen?: boolean;
  readonly?: boolean;
}

type Weight = { membershipId: string; weightBps: number };

const props = defineProps<CategoryFormProps>();
const emit = defineEmits<{ refresh: []; remove: [] }>();
const open = defineModel<boolean>("open", { default: false });
const formId = useId();

const toast = useToast();
const { user } = useUserSession();
const { rooms } = useRoomMemberships();
const currentRoom = computed(() => rooms.value.find((room) => room.id === props.roomId));

const isEdit = computed(() => !!props.category?.id);
const roomName = computed(() => currentRoom.value?.name ?? "this room");
const memberById = computed(() => new Map(props.members.map((member) => [member.id, member])));

const recurringTypeItems = computed(
  () =>
    [
      { label: t("categories.unlimited"), value: "unlimited", icon: "i-lucide-infinity" },
      { label: t("categories.once_mo"), value: "once", icon: "i-lucide-shield" },
      { label: t("common.recurring"), value: "recurring", icon: "i-lucide-repeat" },
    ] as const,
);

const schema = computed(() =>
  z
    .object({
      name: z
        .string(t("common.name_is_required"))
        .trim()
        .min(1, t("common.name_is_required"))
        .max(40, t("categories.keep_it_under_40_characters")),
      recurringType: z.enum(
        ["unlimited", "once", "recurring"],
        t("categories.posting_rule_is_required"),
      ),
      currency: z.enum(["USD", "KHR"], t("common.choose_usd_or_khr")).optional(),
      amountMajor: z.number(t("common.enter_a_valid_amount")).optional(),
      dayOfMonth: z
        .number(t("categories.pick_a_day_of_the_month"))
        .int(t("categories.choose_a_whole_number_day"))
        .min(1, t("categories.choose_a_day_from_1_to_31"))
        .max(31, t("categories.choose_a_day_from_1_to_31"))
        .optional(),
      isActive: z.boolean(t("categories.choose_whether_this_recurring_bill_is_active")).optional(),
      paidByMembershipId: z
        .string(t("common.pick_who_pays"))
        .min(1, t("common.pick_who_pays"))
        .optional(),
      syncCurrentEntry: z
        .boolean(t("categories.choose_whether_to_update_this_month_s_bill"))
        .optional(),
    })
    .superRefine((data, ctx) => {
      if (data.recurringType !== "recurring") return;
      if (data.currency == null) {
        ctx.addIssue({
          code: "custom",
          path: ["currency"],
          message: t("common.choose_usd_or_khr"),
        });
      }
      if (data.amountMajor == null || data.amountMajor <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["amountMajor"],
          message: t("common.amount_must_be_greater_than_0"),
        });
      }
      if (data.dayOfMonth == null) {
        ctx.addIssue({
          code: "custom",
          path: ["dayOfMonth"],
          message: t("categories.pick_a_day_of_the_month"),
        });
      }
      if (typeof data.isActive !== "boolean") {
        ctx.addIssue({
          code: "custom",
          path: ["isActive"],
          message: t("categories.choose_whether_this_recurring_bill_is_active"),
        });
      }
      if (!data.paidByMembershipId) {
        ctx.addIssue({
          code: "custom",
          path: ["paidByMembershipId"],
          message: t("common.pick_who_pays"),
        });
      }
    }),
);

type Schema = z.output<typeof schema.value>;

function isRecurring(data: Schema): data is Required<Schema> {
  return (
    data.recurringType === "recurring" &&
    data.currency != null &&
    data.amountMajor != null &&
    data.dayOfMonth != null &&
    typeof data.isActive === "boolean" &&
    !!data.paidByMembershipId
  );
}

const state = reactive<Partial<Schema> & { attendees: string[] }>({
  amountMajor: 0,
  dayOfMonth: 1,
  isActive: true,
  currency: "USD",
  syncCurrentEntry: false,
  attendees: [],
});

const weights = ref<Weight[]>([]);
const splitEqually = ref(false);
const approximateSplit = computed(
  () => splitEqually.value && weights.value.length > 0 && BPS_TOTAL % weights.value.length !== 0,
);
const hydrating = ref(false);
const submitting = ref(false);

const dayPickerMonth = new CalendarDate(2000, 1, 1);
const dayLabel = computed(() => {
  const day = state.dayOfMonth ?? 1;
  return locale.value === "en" ? dayOrdinal(day) : String(day);
});
const dayOfMonthValue = computed({
  get: () => new CalendarDate(dayPickerMonth.year, dayPickerMonth.month, state.dayOfMonth ?? 1),
  set: (value) => {
    if (value && "day" in value) state.dayOfMonth = value.day;
  },
});

const canSyncCurrentEntry = computed(
  () => !props.readonly && !!props.category?.currentEntryId && state.recurringType === "recurring",
);

const title = computed(() => {
  if (props.readonly) return props.category?.name ?? t("common.category");
  return isEdit.value ? t("categories.edit_category") : t("categories.new_category");
});
const description = computed(() => {
  if (!isEdit.value)
    return t("categories.add_spending_category_for_room", { room: roomName.value });

  return `Update this category for ${roomName.value}.`;
});

function memberName(member: Member) {
  return member.nickname ?? member.userName ?? "—";
}

function isYou(member: Member) {
  return member.userId === user.value?.id;
}

function memberTitle(member: Member) {
  return isYou(member) ? `${memberName(member)} ${t("common.you_2")}` : memberName(member);
}

function avatarTheme(isCurrentUser: boolean) {
  return {
    root: isCurrentUser ? "bg-inverted" : "bg-accented",
    fallback: isCurrentUser ? "text-inverted" : "text-default",
  };
}

const memberItems = computed(() =>
  props.members.map((member) => ({
    label: memberTitle(member),
    value: member.id,
    avatar: { text: payerInitials(memberName(member)), size: "2xs" as const },
  })),
);

const selectedPayer = computed(() =>
  state.paidByMembershipId ? memberById.value.get(state.paidByMembershipId) : undefined,
);

const enabledCurrencies = computed<Currency[]>(() => {
  const room = currentRoom.value;
  const enabled = (
    [
      ["USD", !room || room.usdEnabled],
      ["KHR", !room || room.khrEnabled],
    ] as const
  )
    .filter(([, on]) => on)
    .map(([currency]) => currency);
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
    disabled: props.readonly,
  })),
);

const activeCurrency = computed<Currency>(() => state.currency ?? "USD");

function defaultCurrency(): Currency {
  return enabledCurrencies.value.includes("USD") ? "USD" : enabledCurrencies.value[0]!;
}

const currencySymbol = computed(() => (activeCurrency.value === "KHR" ? "៛" : "$"));
const ledgerNote = computed(() =>
  t("entries.independent_currency_ledger", { currency: activeCurrency.value }),
);

const typeHelp = computed(() => {
  switch (state.recurringType) {
    case "unlimited":
      return t("categories.unlimited_rule_hint");
    case "once":
      return t("categories.once_rule_hint");
    case "recurring":
      return t("categories.recurring_rule_hint");
    default:
      return t("categories.choose_how_bills_are_allowed_to_post");
  }
});

const shareState = computed(() => {
  const totalBps = weights.value.reduce((sum, weight) => sum + weight.weightBps, 0);
  const current = bpsToPercent(totalBps);
  const valid = totalBps === BPS_TOTAL;
  const currentLabel = Number.isInteger(current) ? String(current) : current.toFixed(2);
  return {
    valid,
    message: valid ? undefined : t("categories.allocated_share", { percent: currentLabel }),
    label: props.fullscreen
      ? t("categories.allocated_share", { percent: currentLabel })
      : valid
        ? "Total: 100% (Balanced)"
        : `Total: ${currentLabel}% (Unbalanced)`,
    color: (valid ? "success" : "error") as "success" | "error",
    icon: valid ? "i-lucide-circle-check" : "i-lucide-circle-alert",
  };
});

const equalLabel = computed(() =>
  (state.attendees?.length ?? 0) === 2 ? "Reset to equal (50/50)" : t("common.reset_to_equal"),
);

function moneyLabel(amountMinor: number, currency = activeCurrency.value) {
  return formatMoney({ amount_minor: amountMinor, currency });
}

const saveLabel = computed(() => {
  const verb = isEdit.value ? t("categories.save_category") : t("categories.create_category");
  if (props.fullscreen || state.recurringType !== "recurring") return verb;
  return `${verb} (${moneyLabel(toAmountMinor(activeCurrency.value, state.amountMajor ?? 0))})`;
});

function joinedTime(membershipId: string) {
  const raw = memberById.value.get(membershipId)?.joinedAt;
  const time = raw ? new Date(raw).getTime() : Number.NaN;
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

const shareByMember = computed(() =>
  splitAmount(
    {
      amountMinor: toAmountMinor(activeCurrency.value, state.amountMajor ?? 0),
      weights: weights.value,
      splitEqually: splitEqually.value,
    },
    joinedTime,
  ),
);

function shareText(membershipId: string, included: boolean) {
  if (!included) return "Excluded";
  return `${moneyLabel(shareByMember.value.get(membershipId) ?? 0)} share`;
}

function equalSplit() {
  splitEqually.value = true;
  weights.value = equalSplitSnapshot(weights.value.map(({ membershipId }) => membershipId));
}

function defaultPayerId() {
  return props.members.find((member) => isYou(member))?.id ?? props.members[0]?.id;
}

function isAttendee(id: string) {
  return state.attendees.includes(id);
}

watch(
  () => state.attendees,
  (ids = []) => {
    weights.value = ids.map(
      (membershipId) =>
        weights.value.find((weight) => weight.membershipId === membershipId) ?? {
          membershipId,
          weightBps: 0,
        },
    );
    if (!hydrating.value) equalSplit();
  },
);

watch(
  () => state.recurringType,
  (type) => {
    if (hydrating.value) return;
    if (type !== "recurring") {
      state.attendees = [];
      weights.value = [];
      return;
    }
    if (!state.paidByMembershipId) state.paidByMembershipId = defaultPayerId();
    if (!state.currency) state.currency = defaultCurrency();
    if (state.dayOfMonth == null) state.dayOfMonth = 1;
    if (typeof state.isActive !== "boolean") state.isActive = true;
    if (!state.attendees.length) state.attendees = props.members.map((member) => member.id);
  },
);

function setIncluded(membershipId: string, value: boolean | "indeterminate") {
  const selected = new Set(state.attendees);
  if (value === true) selected.add(membershipId);
  else selected.delete(membershipId);
  state.attendees = props.members.map((member) => member.id).filter((id) => selected.has(id));
}

function setPercent(membershipId: string, value: string | number | null) {
  const row = weights.value.find((weight) => weight.membershipId === membershipId);
  if (!row) return;
  splitEqually.value = false;
  const percent = Number(value);
  row.weightBps = Math.min(
    BPS_TOTAL,
    Math.max(0, percentToBps(Number.isFinite(percent) ? percent : 0)),
  );
}

function weightPercent(membershipId: string) {
  if (splitEqually.value && isAttendee(membershipId)) {
    return Number((100 / weights.value.length).toFixed(2));
  }
  const bps = weights.value.find((weight) => weight.membershipId === membershipId)?.weightBps ?? 0;
  return bpsToPercent(bps);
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
    state.name = undefined;
    state.recurringType = undefined;
    state.currency = defaultCurrency();
    state.amountMajor = props.fullscreen ? undefined : 0;
    state.dayOfMonth = 1;
    state.isActive = true;
    state.paidByMembershipId = defaultPayerId();
    state.syncCurrentEntry = false;
    state.attendees = [];
    weights.value = [];
  });
}

function populate(category: Category) {
  hydrate(() => {
    state.name = category.name;
    state.recurringType = category.recurringType;
    state.syncCurrentEntry = false;
    const template = category.template;
    splitEqually.value = template?.splitEqually ?? false;
    if (category.recurringType === "recurring" && template) {
      state.currency = template.currency;
      state.amountMajor = toAmountMajor(template.currency, template.amountMinor);
      state.dayOfMonth = template.dayOfMonth;
      state.isActive = template.isActive;
      state.paidByMembershipId = template.paidByMembershipId ?? defaultPayerId();
      weights.value = template.memberSnapshot.map(({ membershipId, weightBps }) => ({
        membershipId,
        weightBps,
      }));
      state.attendees = weights.value.map((weight) => weight.membershipId);
      return;
    }
    state.currency = defaultCurrency();
    state.amountMajor = 0;
    state.dayOfMonth = 1;
    state.isActive = true;
    state.paidByMembershipId = defaultPayerId();
    state.attendees = [];
    weights.value = [];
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
    if (props.category) populate(props.category);
    else reset();
  },
  { immediate: true },
);

watch(
  () => props.members,
  (list) => {
    if (!canAutofill()) return;
    if (state.recurringType === "recurring" && list.length && !state.attendees.length) {
      state.attendees = list.map((member) => member.id);
    }
    if (!state.paidByMembershipId) state.paidByMembershipId = defaultPayerId();
  },
);

watch(enabledCurrencies, (items) => {
  if (!canAutofill() || (state.currency && items.includes(state.currency))) return;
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
  if (props.readonly || !props.roomId || submitting.value) return;
  const { data } = event;
  if (isRecurring(data) && !shareState.value.valid) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.shares_must_total_100"),
      description: shareState.value.message,
    });
    return;
  }

  const recurring = isRecurring(data);
  const payload = recurring
    ? {
        name: data.name,
        recurringType: data.recurringType,
        currency: data.currency,
        amountMinor: toAmountMinor(data.currency, data.amountMajor),
        dayOfMonth: data.dayOfMonth,
        isActive: data.isActive,
        paidByMembershipId: data.paidByMembershipId,
        splitEqually: splitEqually.value,
        memberSnapshot: weights.value.map(({ membershipId, weightBps }) => ({
          membershipId,
          weightBps,
        })),
      }
    : { name: data.name, recurringType: data.recurringType };

  submitting.value = true;
  try {
    const category = props.category;
    const editing = !!category && isEdit.value;
    const res = await $fetch<ApiResponse<unknown>>(
      editing
        ? `/api/rooms/${props.roomId}/categories/${category.id}`
        : `/api/rooms/${props.roomId}/categories`,
      {
        method: editing ? "PATCH" : "POST",
        body:
          editing && recurring
            ? { ...payload, syncCurrentEntry: !!state.syncCurrentEntry }
            : payload,
      },
    );
    if (!isSuccessResponse(res)) throw new Error(res.status.message);

    open.value = false;
    toast.add({
      icon: "i-lucide-circle-check",
      title: editing ? t("categories.category_updated") : t("categories.category_created"),
      color: "success",
    });
    emit("refresh");
  } catch (error) {
    showError(error, t("categories.could_not_save_category"));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    fullscreen
    :dismissible="!submitting"
    closeIcon="i-lucide-chevron-left"
    :close="{ disabled: submitting }"
    :ui="fullscreenModalUi"
  >
    <template v-if="$slots.default" #default="slotProps">
      <slot v-bind="slotProps" />
    </template>

    <template v-if="fullscreen && isEdit && !readonly" #actions>
      <UButton
        icon="i-lucide-trash-2"
        :aria-label="$t('common.remove')"
        color="neutral"
        variant="ghost"
        class="absolute inset-e-2 top-[calc(env(safe-area-inset-top)+0.375rem)] size-11 justify-center"
        :disabled="submitting"
        @click="emit('remove')"
      />
    </template>

    <template #body>
      <UTheme
        :props="{
          button: { size: 'lg' },
          formField: {
            ui: {
              label: fullscreen
                ? 'text-sm font-semibold text-highlighted'
                : 'font-sans text-xs font-semibold tracking-wider text-muted uppercase',
            },
          },
          input: {
            size: 'lg',
            ui: { root: 'w-full', base: fullscreen ? 'min-h-11' : '' },
          },
          select: {
            size: 'lg',
            ui: { base: fullscreen ? 'min-h-11 w-full' : 'w-full' },
          },
          tabs: { size: 'lg' },
        }"
      >
        <UForm
          :id="formId"
          :schema="schema"
          :state="state"
          class="space-y-5"
          :class="{ 'mx-auto max-w-xl': fullscreen }"
          :disabled="readonly"
          @submit="onSubmit"
        >
          <UAlert
            v-if="isEdit && !readonly && category?.recurringType === 'recurring'"
            icon="i-lucide-repeat"
            :title="$t('categories.recurring_template')"
            :description="
              $t(
                'categories.edits_change_future_auto_posts_this_month_s_bill_stays_as_posted_unles',
              )
            "
            variant="subtle"
          />

          <UFormField :label="$t('categories.category_name')" name="name" required>
            <UInput
              v-model="state.name"
              :autofocus="!fullscreen"
              :placeholder="$t('categories.category_name_example')"
            />
          </UFormField>

          <UFormField :label="$t('categories.posting_rule')" name="recurringType" required>
            <div class="grid grid-cols-3 gap-2">
              <UButton
                v-for="item in recurringTypeItems"
                :key="item.value"
                :icon="fullscreen ? undefined : item.icon"
                :label="item.label"
                :size="fullscreen ? 'md' : 'sm'"
                :color="state.recurringType === item.value ? 'primary' : 'neutral'"
                :variant="state.recurringType === item.value ? 'soft' : 'outline'"
                :class="
                  fullscreen
                    ? 'min-h-11 justify-center px-1 text-center'
                    : 'justify-center rounded-full'
                "
                :ui="fullscreen ? { label: 'whitespace-normal' } : undefined"
                :aria-pressed="state.recurringType === item.value"
                :disabled="readonly"
                @click="state.recurringType = item.value"
              />
            </div>

            <p
              class="mt-1.5 flex items-center gap-1.5 font-sans text-muted"
              :class="fullscreen ? 'text-xs' : 'text-[11px]'"
            >
              <UIcon
                v-if="!fullscreen"
                name="i-lucide-info"
                class="size-3.5 shrink-0 text-primary"
              />
              {{ typeHelp }}
            </p>
          </UFormField>

          <UAlert
            v-if="readonly && state.recurringType === 'recurring' && !category?.template"
            :title="$t('categories.no_template')"
            variant="subtle"
            color="neutral"
          />

          <template v-else-if="state.recurringType === 'recurring'">
            <UFormField :label="$t('common.amount_currency')" name="amountMajor" required>
              <div class="flex items-center gap-2">
                <UInput
                  v-model="state.amountMajor"
                  type="number"
                  min="0"
                  :step="activeCurrency === 'KHR' ? 1 : 0.01"
                  :inputmode="activeCurrency === 'KHR' ? 'numeric' : 'decimal'"
                  :placeholder="activeCurrency === 'KHR' ? '0' : '0.00'"
                >
                  <template #leading>
                    <span
                      class="font-sans text-highlighted"
                      :class="fullscreen ? 'text-sm' : 'text-xl font-bold sm:text-3xl'"
                    >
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
                  :ui="
                    fullscreen
                      ? {
                          list: 'min-h-11 bg-default ring-1 ring-inset ring-accented',
                          indicator: 'bg-primary/10 shadow-none',
                          trigger: 'min-w-11 data-[state=active]:text-primary',
                          label: 'font-semibold',
                        }
                      : { trigger: 'font-sans', label: 'font-semibold' }
                  "
                />
              </div>

              <p
                v-if="!fullscreen"
                class="mt-1.5 flex items-center gap-1.5 font-sans text-[11px] text-muted"
              >
                <UIcon name="i-lucide-info" class="size-3.5 text-primary" />
                {{ ledgerNote }}
              </p>
            </UFormField>

            <div class="grid grid-cols-2 gap-3">
              <UFormField :label="$t('categories.day_of_month')" name="dayOfMonth" required>
                <UPopover>
                  <UButton
                    icon="i-lucide-calendar"
                    :label="dayLabel"
                    color="neutral"
                    variant="outline"
                    class="w-full"
                    :class="{ 'min-h-11': fullscreen }"
                    :disabled="readonly"
                  />
                  <template #content="{ close }">
                    <UCalendar
                      v-model="dayOfMonthValue"
                      prevent-deselect
                      :month-controls="false"
                      :year-controls="false"
                      :view-control="false"
                      :week-starts-on="1"
                      :ui="{ header: 'hidden' }"
                      @update:model-value="close"
                    />
                  </template>
                </UPopover>
              </UFormField>

              <UFormField :label="$t('common.paid_by')" name="paidByMembershipId" required>
                <USelect
                  v-model="state.paidByMembershipId"
                  :items="memberItems"
                  :avatar="
                    fullscreen
                      ? undefined
                      : {
                          src: selectedPayer?.avatarUrl || undefined,
                          text: selectedPayer ? payerInitials(memberName(selectedPayer)) : '',
                          loading: 'lazy',
                          size: '2xs',
                        }
                  "
                />
              </UFormField>
            </div>

            <UFormField
              :label="$t('common.active')"
              name="isActive"
              :description="$t('categories.paused_templates_stop_auto_posting')"
              orientation="horizontal"
            >
              <USwitch v-model="state.isActive" />
            </UFormField>

            <UFormField
              v-if="canSyncCurrentEntry"
              :label="$t('categories.update_this_month_s_entry_too')"
              name="syncCurrentEntry"
              :description="$t('categories.also_update_the_bill_already_posted_this_month')"
              orientation="horizontal"
            >
              <USwitch v-model="state.syncCurrentEntry" />
            </UFormField>

            <UFormField>
              <div
                :class="
                  fullscreen
                    ? 'space-y-2 border-t border-default pt-4'
                    : 'space-y-2 rounded-md border border-default bg-muted/50 p-2'
                "
              >
                <div class="flex items-center justify-between gap-2 border-b border-default pb-2.5">
                  <p
                    class="flex items-center gap-1.5 font-sans font-semibold"
                    :class="
                      fullscreen
                        ? 'text-sm text-highlighted'
                        : 'text-[11px] tracking-wider text-toned uppercase'
                    "
                  >
                    <UIcon v-if="!fullscreen" name="i-lucide-users" class="size-3.5" />
                    {{ $t("common.split_with_roommates") }}
                  </p>
                  <UButton
                    v-if="!readonly"
                    :label="fullscreen ? $t('categories.split_equally') : equalLabel"
                    :size="fullscreen ? 'sm' : 'xs'"
                    :color="fullscreen ? 'primary' : 'neutral'"
                    variant="ghost"
                    :disabled="!weights.length"
                    @click="equalSplit"
                  />
                </div>

                <p v-if="members.length === 0" class="text-sm text-muted">
                  {{ $t("common.no_members_yet") }}
                </p>
                <ul
                  v-else
                  :class="
                    fullscreen ? 'divide-y divide-default border-b border-default' : 'space-y-1'
                  "
                >
                  <li
                    v-for="member in members"
                    :key="member.id"
                    class="flex items-center justify-between gap-2 bg-default"
                    :class="
                      fullscreen
                        ? 'min-h-13 py-1.5'
                        : 'rounded-lg border border-default px-3.5 py-1.5'
                    "
                  >
                    <div class="flex min-w-0 items-center gap-2.5">
                      <UCheckbox
                        :aria-label="memberName(member)"
                        :model-value="isAttendee(member.id)"
                        :disabled="readonly"
                        @update:model-value="setIncluded(member.id, $event)"
                      />
                      <UAvatar
                        v-if="!fullscreen"
                        :src="member.avatarUrl || undefined"
                        :text="payerInitials(memberName(member))"
                        size="xs"
                        :ui="avatarTheme(isYou(member))"
                      />
                      <div class="min-w-0">
                        <p class="truncate text-sm font-semibold text-highlighted">
                          {{ memberName(member) }}
                          <span v-if="isYou(member)" class="font-sans font-normal text-dimmed">
                            {{ $t("common.you_2") }}
                          </span>
                        </p>
                        <p v-if="!fullscreen" class="font-sans text-muted">
                          {{ shareText(member.id, isAttendee(member.id)) }}
                        </p>
                      </div>
                    </div>

                    <div class="flex shrink-0 items-center gap-1">
                      <span
                        v-if="approximateSplit && isAttendee(member.id)"
                        class="text-xs text-dimmed"
                      >
                        ≈
                      </span>
                      <UInput
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        inputmode="decimal"
                        :aria-label="`${memberName(member)} (%)`"
                        :model-value="weightPercent(member.id)"
                        :disabled="readonly || !isAttendee(member.id)"
                        :ui="{
                          root: 'w-20',
                          base: fullscreen
                            ? 'min-h-11 text-center font-semibold'
                            : 'text-center font-sans font-bold',
                        }"
                        @update:model-value="setPercent(member.id, $event)"
                      />
                      <span class="font-sans text-xs text-dimmed">%</span>
                    </div>
                  </li>
                </ul>

                <p
                  v-if="fullscreen"
                  class="flex flex-wrap items-center gap-1.5 pt-1 text-xs"
                  :class="shareState.valid ? 'text-muted' : 'text-error'"
                >
                  <UIcon
                    :name="shareState.icon"
                    class="size-4"
                    :class="{ 'text-success': shareState.valid }"
                  />
                  {{ shareState.label }}
                  <span v-if="!shareState.valid">{{ $t("common.shares_must_total_100") }}</span>
                </p>

                <div
                  v-else
                  class="flex items-center justify-between gap-2 pt-0.5 sm:justify-center"
                >
                  <span class="font-sans text-xs text-muted sm:hidden">{{
                    $t("common.allocation_status")
                  }}</span>
                  <UBadge
                    :color="shareState.color"
                    :icon="shareState.icon"
                    :label="shareState.label"
                    variant="subtle"
                    class="rounded-full"
                  />
                </div>
              </div>
            </UFormField>
          </template>
        </UForm>
      </UTheme>
    </template>

    <template v-if="!readonly" #footer="{ close }">
      <UButton
        v-if="fullscreen"
        type="submit"
        :form="formId"
        :label="saveLabel"
        :loading="submitting"
        :disabled="state.recurringType === 'recurring' && !shareState.valid"
        size="lg"
        block
        class="mx-auto min-h-11 max-w-xl"
      />

      <div v-else class="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <UButton
          :label="$t('common.cancel')"
          color="neutral"
          variant="ghost"
          class="order-2 justify-center md:order-1"
          @click="close"
        />
        <UButton
          type="submit"
          :form="formId"
          :label="saveLabel"
          :loading="submitting"
          class="order-1 justify-center md:order-2"
        />
      </div>
    </template>
  </UModal>
</template>
