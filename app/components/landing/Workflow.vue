<script setup lang="ts">
const steps = [
  {
    title: "Bring your people",
    description: "Create a room and share an invite link or code. Housemates join that room.",
    icon: "i-lucide-user-plus",
  },
  {
    title: "Add everyday bills",
    description:
      "Pick USD or KHR, who paid, and who shares the cost. Shares on a bill add up to 100%.",
    icon: "i-lucide-receipt",
  },
  {
    title: "Square up, move on",
    description:
      "See the fewest transfers that settle the month. You pay each other directly. Tracker doesn't move the money.",
    icon: "i-lucide-handshake",
  },
];
</script>

<template>
  <section
    id="how-it-works"
    class="scroll-mt-20 border-y border-default bg-muted py-12 sm:py-16 lg:py-20"
  >
    <UContainer>
      <div class="max-w-2xl md:mx-auto md:text-center">
        <p class="font-sans text-xs font-semibold tracking-wider text-toned uppercase">
          Simple workflow
        </p>

        <h2
          class="mt-2 font-serif text-2xl font-bold tracking-tight text-pretty text-highlighted sm:text-4xl"
        >
          How Tracker keeps it smooth
        </h2>
      </div>

      <ol class="mt-8 space-y-4 md:hidden">
        <li
          v-for="(step, index) in steps"
          :key="step.title"
          class="flex items-start gap-3.5 rounded-xl border border-default bg-default p-4"
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-lg border border-default bg-muted font-sans text-xs font-semibold text-highlighted tabular-nums"
          >
            {{ String(index + 1).padStart(2, "0") }}
          </span>

          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-bold text-highlighted">{{ step.title }}</h3>
            <p class="mt-1 text-xs leading-relaxed text-muted">{{ step.description }}</p>
          </div>
        </li>
      </ol>

      <div class="mt-10 hidden gap-6 md:grid md:grid-cols-3">
        <div
          v-for="(step, index) in steps"
          :key="step.title"
          class="rounded-xl border border-default bg-default p-6"
        >
          <div class="flex items-center justify-between gap-3">
            <p
              class="font-sans text-xs font-semibold tracking-wider text-dimmed uppercase tabular-nums"
            >
              {{ String(index + 1).padStart(2, "0") }} · Step
            </p>
            <span class="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <UIcon :name="step.icon" class="size-5" />
            </span>
          </div>

          <h3 class="mt-4 text-base font-bold text-highlighted">{{ step.title }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-muted">{{ step.description }}</p>
        </div>
      </div>
    </UContainer>
  </section>
</template>
