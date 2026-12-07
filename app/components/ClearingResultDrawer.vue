<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import type { ClearingResult } from "#shared/utils/overview";

const props = defineProps<{
  result: ClearingResult | null;
  roomName: string;
  members: ReadonlyMap<string, { avatarUrl?: string | null; color?: string | null }>;
  canClearMore: boolean;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ clearMore: [] }>();

const { t, locale } = useI18n();
const billDate = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: "numeric",
      month: "short",
      timeZone: PHNOM_PENH_TZ,
    }),
);
const billColumns = computed<TableColumn<ClearingResult["bills"][number]>[]>(() => [
  {
    id: "bill",
    header: t("entries.bill"),
    cell: ({ row: { original: bill } }) =>
      entryTitle(bill.notes, bill.categoryName ?? t("common.uncategorized")),
    meta: { class: { th: "w-[29%]", td: "font-semibold text-highlighted" } },
  },
  {
    accessorKey: "date",
    header: t("entries.date"),
    cell: ({ row }) => billDate.value.format(new Date(row.original.date)),
    meta: { class: { th: "w-[17%]" } },
  },
  {
    accessorKey: "paidBy",
    header: t("common.paid_by"),
    cell: ({ row }) => row.original.paidBy || t("common.member"),
    meta: { class: { th: "w-[28%]" } },
  },
  {
    accessorKey: "amountMinor",
    header: t("common.amount"),
    cell: ({ row: { original: bill } }) =>
      formatMoney({ amount_minor: bill.amountMinor, currency: bill.currency }),
    meta: {
      class: { th: "w-[26%] text-end", td: "text-end font-semibold text-highlighted tabular-nums" },
    },
  },
]);
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="$t('settlement.suggested_transfers')"
    :description="$t('entries.transfers_for_cleared_bills')"
    handle-only
    fixed
    :ui="{
      content: 'rounded-t-2xl',
      container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
    }"
  >
    <template #body>
      <div class="space-y-4">
        <section v-if="result?.bills.length" class="space-y-2">
          <h2 class="text-sm font-semibold text-toned">{{ $t("settlement.cleared_bills") }}</h2>
          <UTable
            :data="result.bills"
            :columns="billColumns"
            :get-row-id="(bill) => bill.id"
            :ui="{
              root: 'overflow-hidden rounded-xl border border-default',
              base: 'w-full table-fixed',
              thead: 'bg-elevated',
              separator: 'bg-border',
              th: 'px-2 py-2 text-xs leading-normal wrap-anywhere text-toned sm:text-sm',
              td: 'px-2 py-2.5 text-xs leading-normal wrap-anywhere whitespace-normal text-toned sm:text-sm',
            }"
          />
        </section>

        <SuggestedTransfers
          v-for="plan in result?.plans"
          :key="plan.currency"
          :currency="plan.currency"
          :transfers="plan.suggestTransfer"
          :members="members"
          :heading="plan.currency"
        />
      </div>
    </template>

    <template #footer>
      <UButton :label="$t('common.back')" block size="lg" class="min-h-11" @click="open = false" />
    </template>
  </UDrawer>
</template>
