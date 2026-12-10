<script setup lang="ts">
import type { NavigationMenuItem } from "@nuxt/ui";

const { loggedIn } = useUserSession();
const menuOpen = ref(false);

const primaryCta = computed(() =>
  loggedIn.value ? { to: "/rooms", label: "Your rooms" } : { to: "/sign-up", label: "Get started" },
);

const navItems: Array<NavigationMenuItem> = [
  { label: "How it works", to: "#how-it-works" },
  { label: "Features", to: "#features" },
  { label: "USD + KHR", to: "#currencies" },
  { label: "FAQ", to: "#faq" },
];
</script>

<template>
  <UHeader
    v-model:open="menuOpen"
    mode="slideover"
    :toggle="{ size: 'md', class: 'size-9 justify-center' }"
    :ui="{
      root: 'border-b border-default bg-default/90 backdrop-blur-md',
      title: 'font-serif text-lg font-bold tracking-tight text-highlighted',
      right: 'gap-2',
    }"
  >
    <template #left>
      <NuxtLink
        to="/"
        class="flex items-center gap-3 font-serif text-2xl font-bold text-highlighted"
      >
        <img src="/logo.svg" alt="" width="28" height="28" class="dark:invert" />
        Tracker
      </NuxtLink>
    </template>

    <UNavigationMenu :items="navItems" color="neutral" variant="link" />

    <template #right>
      <AppearancePicker v-if="!loggedIn" />

      <UButton
        v-if="!loggedIn"
        to="/sign-in"
        label="Sign in"
        color="neutral"
        variant="ghost"
        size="md"
        class="hidden h-9 justify-center px-3 sm:inline-flex"
      />

      <UButton
        :to="primaryCta.to"
        :label="primaryCta.label"
        trailing-icon="i-lucide-arrow-right"
        size="md"
        class="hidden h-9 justify-center px-3 sm:inline-flex"
      />
    </template>

    <template #body>
      <p class="mb-3 font-sans text-xs font-medium tracking-wider text-muted uppercase">
        Explore Tracker
      </p>

      <UNavigationMenu
        :items="navItems"
        orientation="vertical"
        variant="link"
        color="neutral"
        :ui="{
          list: 'gap-1',
          link: 'px-3 py-3 text-base',
          linkLeadingIcon: 'size-5 text-muted',
        }"
      />

      <div class="mt-6 space-y-2.5">
        <UButton
          :to="primaryCta.to"
          :label="primaryCta.label"
          size="lg"
          block
          class="min-h-11 justify-center"
        />
        <UButton
          v-if="!loggedIn"
          to="/sign-in"
          label="Sign in"
          color="neutral"
          variant="outline"
          size="lg"
          block
          class="min-h-11 justify-center"
        />
      </div>
    </template>
  </UHeader>
</template>
