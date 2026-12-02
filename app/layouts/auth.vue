<script setup lang="ts">
const { locale } = useI18n();

useHead({ htmlAttrs: { lang: locale } });
</script>

<template>
  <div class="min-h-dvh bg-default px-5 pt-7 pb-10 font-sans text-default sm:pt-12">
    <div class="mx-auto max-w-sm">
      <header class="mb-6 flex items-center justify-between gap-3">
        <NuxtLink
          to="/"
          class="flex items-center gap-3 font-serif text-2xl font-bold text-highlighted"
        >
          <img src="/logo.svg" alt="" width="28" height="28" />
          Tracker
        </NuxtLink>

        <LanguageSwitcher
          icon="i-lucide-globe"
          variant="outline"
          class="min-h-11 px-3 font-semibold"
        />
      </header>
      <main>
        <UTheme
          :props="{
            alert: { icon: 'i-lucide-alert-circle', color: 'error', variant: 'subtle' },
            button: { size: 'lg', block: true },
            checkbox: { color: 'neutral' },
            input: { size: 'lg' },
            selectMenu: { size: 'lg' },
          }"
          :ui="{
            alert: { root: 'mb-4' },
            button: {
              base: 'min-h-12 font-bold',
            },
            checkbox: { label: 'text-sm leading-relaxed text-default' },
            input: {
              root: 'w-full',
              base: 'min-h-12 px-4 placeholder:text-muted',
            },
            selectMenu: { base: 'min-h-12 w-full ps-4 pe-9', content: 'min-w-64' },
          }"
        >
          <slot />
        </UTheme>
      </main>
    </div>
  </div>
</template>
