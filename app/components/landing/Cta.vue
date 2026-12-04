<script setup lang="ts">
const { loggedIn } = useUserSession();

const primaryCta = computed(() =>
  loggedIn.value
    ? { to: "/rooms", label: "Go to your rooms" }
    : { to: "/sign-in", label: "Start your household" },
);
</script>

<template>
  <section class="bg-default pb-12 sm:pb-16 lg:pb-20">
    <UContainer>
      <div
        class="rounded-2xl border border-default bg-muted px-6 py-10 text-center sm:px-12 sm:py-14 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:text-left"
      >
        <div class="max-w-xl">
          <h2 class="font-serif text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
            Ready to simplify roommate life?
          </h2>
          <p class="mt-2 text-sm text-muted sm:text-base">
            Create a room, invite your housemates, and settle up without the spreadsheet.
          </p>
        </div>

        <UButton
          :to="primaryCta.to"
          :label="primaryCta.label"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          class="mt-6 min-h-11 w-full justify-center sm:w-auto lg:mt-0 lg:shrink-0"
        />
      </div>
    </UContainer>
  </section>
</template>
