<script setup lang="ts">
const shares = [
  { name: "Seth", percent: "40%", width: "w-[40%]", bar: "bg-primary" },
  { name: "Ly", percent: "30%", width: "w-[30%]", bar: "bg-inverted/25" },
  { name: "Dara", percent: "30%", width: "w-[30%]", bar: "bg-accented" },
];

const scheduledBills = [
  { day: "1st", name: "Rent", amount: "$60.00" },
  { day: "1st", name: "Wi-Fi", amount: "$25.00" },
];
</script>

<template>
  <section id="features" class="scroll-mt-20 bg-default py-12 sm:py-16 lg:py-20">
    <UContainer>
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        <div
          class="flex flex-col justify-between gap-6 rounded-xl border border-default bg-default p-5 sm:p-6"
        >
          <div class="flex items-start gap-3">
            <span
              class="grid size-10 shrink-0 place-items-center rounded-lg border border-default bg-muted text-toned"
            >
              <UIcon name="i-lucide-chart-pie" class="size-5" />
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-2">
                <h3 class="text-sm font-bold text-highlighted sm:text-base">
                  A bigger room? Custom % splits
                </h3>
                <UBadge
                  label="100%"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  class="shrink-0 font-sans tabular-nums"
                />
              </div>

              <p class="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                Set a share for each person on that bill. A larger room can take 40%, the others
                30%. Shares must add up to 100%.
              </p>
            </div>
          </div>

          <div>
            <div
              class="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted ring-1 ring-default"
            >
              <span v-for="share in shares" :key="share.name" :class="[share.width, share.bar]" />
            </div>

            <div
              class="mt-2.5 flex justify-between font-sans text-xs font-medium text-muted tabular-nums"
            >
              <span v-for="share in shares" :key="share.name">
                {{ share.name }} {{ share.percent }}
              </span>
            </div>
          </div>
        </div>

        <div
          class="flex flex-col justify-between gap-6 rounded-xl border border-default bg-default p-5 sm:p-6"
        >
          <div class="flex items-start gap-3">
            <span
              class="grid size-10 shrink-0 place-items-center rounded-lg border border-default bg-muted text-toned"
            >
              <UIcon name="i-lucide-repeat" class="size-5" />
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex items-start justify-between gap-2">
                <h3 class="text-sm font-bold text-highlighted sm:text-base">
                  Recurring bills, one less reminder
                </h3>
                <UBadge
                  label="Auto"
                  color="primary"
                  variant="subtle"
                  size="sm"
                  class="shrink-0 font-sans"
                />
              </div>

              <p class="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                Rent, Wi-Fi, and trash can post on the 1st from a template you set once. No monthly
                reminder in the group chat.
              </p>
            </div>
          </div>

          <ul
            class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-muted text-xs sm:text-sm"
          >
            <li
              v-for="bill in scheduledBills"
              :key="bill.name"
              class="flex items-center justify-between gap-3 px-3.5 py-2.5"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="font-sans text-muted tabular-nums">{{ bill.day }}</span>
                <span class="text-dimmed">·</span>
                <span class="truncate font-medium text-highlighted">{{ bill.name }}</span>
              </span>

              <span class="flex shrink-0 items-center gap-2 font-sans tabular-nums">
                <span class="font-semibold text-highlighted">{{ bill.amount }}</span>
                <span class="hidden text-xs text-muted sm:inline">· Auto-posted</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
    </UContainer>
  </section>
</template>
