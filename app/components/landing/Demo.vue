<script setup lang="ts">
import type { TabsItem } from "@nuxt/ui";

type Currency = "USD" | "KHR";

const currency = ref<Currency>("USD");

const ledgers = {
  USD: {
    total: "$60.00",
    bills: [{ name: "Rent", payer: "Seth paid", share: "$20.00 each", amount: "$60.00" }],
    transfers: [
      { from: "Ly", to: "Seth", amount: "$20.00" },
      { from: "Dara", to: "Seth", amount: "$20.00" },
    ],
    netLabel: "Seth gets back",
    net: "+$40.00",
  },
  KHR: {
    total: "៛120,000",
    bills: [{ name: "Market run", payer: "Ly paid", share: "៛40,000 each", amount: "៛120,000" }],
    transfers: [
      { from: "Seth", to: "Ly", amount: "៛40,000" },
      { from: "Dara", to: "Ly", amount: "៛40,000" },
    ],
    netLabel: "Ly gets back",
    net: "+៛80,000",
  },
};

const ledger = computed(() => ledgers[currency.value]);

const currencyItems = computed<Array<TabsItem>>(() => [
  { label: `USD ${ledgers.USD.total}`, value: "USD" },
  { label: `KHR ${ledgers.KHR.total}`, value: "KHR" },
]);

const viewItems: Array<TabsItem> = [
  { label: "Balances", slot: "balances" },
  { label: "Shared bills", slot: "bills" },
];
</script>

<template>
  <div
    id="demo"
    class="scroll-mt-24 overflow-hidden rounded-xl border border-default bg-default text-left"
  >
    <div
      class="flex flex-col gap-3 border-b border-default p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
    >
      <div class="flex min-w-0 items-center gap-3">
        <UAvatar
          text="R"
          size="md"
          :ui="{
            root: 'rounded-lg bg-muted ring-1 ring-default',
            fallback: 'font-bold text-highlighted',
          }"
        />
        <div class="min-w-0">
          <p class="truncate text-sm font-bold text-highlighted">Riverside home</p>
          <p class="text-xs text-muted">3 roommates</p>
        </div>
      </div>

      <UTabs
        v-model="currency"
        :items="currencyItems"
        :content="false"
        color="neutral"
        size="sm"
        class="w-full sm:w-auto"
        :ui="{ trigger: 'tabular-nums' }"
      />
    </div>

    <div class="p-4 sm:p-5">
      <UTabs
        :items="viewItems"
        color="neutral"
        variant="link"
        size="sm"
        :ui="{ list: 'mb-3 border-b border-default' }"
      >
        <template #balances>
          <div class="divide-y divide-default overflow-hidden rounded-lg border border-default">
            <ul class="divide-y divide-default bg-muted">
              <li
                v-for="transfer in ledger.transfers"
                :key="`${transfer.from}-${transfer.to}`"
                class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <span class="flex min-w-0 items-center gap-2.5 text-default">
                  <UAvatar :text="transfer.from.charAt(0)" size="2xs" />
                  <span class="truncate">{{ transfer.from }} pays {{ transfer.to }}</span>
                </span>
                <span class="shrink-0 font-sans font-semibold text-highlighted tabular-nums">
                  {{ transfer.amount }}
                </span>
              </li>
            </ul>

            <div class="flex items-center justify-between gap-3 bg-default px-3.5 py-2.5 text-sm">
              <span class="flex items-center gap-1.5 font-semibold text-success">
                <UIcon name="i-lucide-circle-check" class="size-4 shrink-0" />
                {{ ledger.netLabel }}
              </span>
              <UBadge
                :label="ledger.net"
                color="success"
                variant="subtle"
                size="sm"
                class="font-sans tabular-nums"
              />
            </div>
          </div>
        </template>

        <template #bills>
          <ul
            class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-muted"
          >
            <li
              v-for="bill in ledger.bills"
              :key="bill.name"
              class="flex items-center justify-between gap-3 px-3.5 py-3 text-sm"
            >
              <span class="min-w-0">
                <span class="block truncate font-medium text-highlighted">{{ bill.name }}</span>
                <span class="text-xs text-muted">{{ bill.payer }} · {{ bill.share }}</span>
              </span>
              <span class="shrink-0 font-sans font-semibold text-highlighted tabular-nums">
                {{ bill.amount }}
              </span>
            </li>
          </ul>
        </template>
      </UTabs>
    </div>

    <div class="border-t border-default bg-muted/50 px-4 py-2.5">
      <p class="flex items-center justify-center gap-1.5 text-xs text-muted">
        <UIcon name="i-lucide-arrow-right-left" class="size-3.5 shrink-0" />
        Two separate ledgers. No exchange rate.
      </p>
    </div>
  </div>
</template>
