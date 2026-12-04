<script setup lang="ts">
const ledgers = [
  {
    name: "Rent",
    currency: "USD ledger",
    total: "$60.00",
    share: "$20.00 each",
    settledTag: "Settled in USD",
    icon: "i-lucide-house",
  },
  {
    name: "Market run",
    currency: "KHR ledger",
    total: "៛120,000",
    share: "៛40,000 each",
    settledTag: "Settled in KHR",
    icon: "i-lucide-shopping-basket",
  },
];
</script>

<template>
  <section
    id="currencies"
    class="scroll-mt-20 border-y border-default bg-muted py-12 sm:py-16 lg:py-20"
  >
    <UContainer>
      <div class="mx-auto max-w-2xl text-center">
        <p class="font-sans text-xs font-semibold tracking-wider text-toned uppercase">
          One home. Two currencies.
        </p>

        <h2
          class="mt-2 font-serif text-2xl font-bold tracking-tight text-pretty text-highlighted sm:text-4xl"
        >
          Life happens in dollars and riel
        </h2>

        <p class="mt-3 text-sm leading-relaxed text-pretty text-muted sm:text-base">
          Your landlord takes dollars. The local market takes riel. Tracker keeps two independent
          ledgers so housemates settle each currency accurately without conversion.
        </p>
      </div>

      <div
        class="mt-8 grid grid-cols-1 gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:mx-auto lg:max-w-4xl"
      >
        <div
          v-for="ledger in ledgers"
          :key="ledger.currency"
          class="flex flex-col justify-between rounded-xl border border-default bg-default p-5 sm:p-6"
        >
          <div class="flex items-center gap-3">
            <span
              class="grid size-9 shrink-0 place-items-center rounded-lg border border-default bg-muted text-toned"
            >
              <UIcon :name="ledger.icon" class="size-4.5" />
            </span>
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-highlighted">{{ ledger.name }}</p>
              <p class="text-xs text-dimmed">{{ ledger.currency }}</p>
            </div>
          </div>

          <div class="mt-6">
            <p class="font-sans text-2xl font-bold text-highlighted tabular-nums sm:text-3xl">
              {{ ledger.total }}
            </p>
            <p class="mt-1 text-sm text-muted tabular-nums">{{ ledger.share }}</p>

            <UBadge
              :label="ledger.settledTag"
              color="neutral"
              variant="subtle"
              size="sm"
              class="mt-4 font-sans"
            />
          </div>
        </div>
      </div>
    </UContainer>
  </section>
</template>
