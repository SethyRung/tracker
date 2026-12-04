<script setup lang="ts">
const { loggedIn } = useUserSession();

const primaryCta = computed(() =>
  loggedIn.value
    ? { to: "/rooms", label: "Go to your rooms" }
    : { to: "/sign-in", label: "Start your household" },
);

const highlights = ["USD + KHR separate", "100% exact splits", "Fewest transfers"];
</script>

<template>
  <section class="bg-default">
    <UContainer class="py-10 sm:py-16 lg:py-24">
      <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div class="space-y-6 lg:col-span-6">
          <UBadge
            color="neutral"
            variant="outline"
            size="md"
            class="rounded-full bg-muted font-sans"
          >
            <span class="size-1.5 rounded-full bg-primary" />
            Made for shared living · USD + KHR
          </UBadge>

          <h1
            class="font-serif text-4xl leading-[1.12] font-bold tracking-tight text-highlighted sm:text-5xl lg:text-[3.25rem]"
          >
            Share a home.<br />
            <span class="underline decoration-primary decoration-4 underline-offset-4">
              Not the money stress.
            </span>
          </h1>

          <p class="max-w-lg text-base leading-relaxed text-muted sm:text-lg">
            Rent, groceries, and who paid last time. Keep it all in one place, split fairly, and
            know exactly who owes what. Dollars and riel included.
          </p>

          <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
            <UButton
              :to="primaryCta.to"
              :label="primaryCta.label"
              trailing-icon="i-lucide-arrow-right"
              size="lg"
              class="min-h-11 justify-center sm:w-auto"
            />

            <UButton
              to="#demo"
              label="Try interactive demo"
              icon="i-lucide-circle-play"
              color="neutral"
              variant="outline"
              size="lg"
              class="min-h-11 justify-center sm:w-auto"
            />
          </div>

          <ul
            class="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-default pt-5 text-xs font-medium text-muted"
          >
            <li v-for="item in highlights" :key="item" class="flex items-center gap-1.5">
              <span class="size-1.5 rounded-full bg-primary" />
              <span>{{ item }}</span>
            </li>
          </ul>
        </div>

        <div class="lg:col-span-6">
          <LandingDemo />
        </div>
      </div>
    </UContainer>
  </section>
</template>
