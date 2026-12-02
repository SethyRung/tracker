<script setup lang="ts">
const { t, locale } = useI18n();

useHead({ htmlAttrs: { lang: locale } });

const { signOut } = useUserSession();

function onSignOut() {
  return signOut({
    onSuccess: async () => {
      await navigateTo("/");
    },
  });
}

const route = useRoute();
const roomId = computed(() => (route.params.roomId as string | undefined) ?? "");
const hasRoom = computed(() => roomId.value.length > 0);
const isAccount = computed(() => route.path === "/account");

const navItems = computed(() => [
  {
    icon: "i-lucide-layout-dashboard",
    label: t("common.overview"),
    to: `/rooms/${roomId.value}/dashboard`,
  },
  { icon: "i-lucide-receipt-text", label: t("common.ledger"), to: `/rooms/${roomId.value}/entries` },
  { icon: "i-lucide-shapes", label: t("common.categories"), to: `/rooms/${roomId.value}/categories` },
  { icon: "i-lucide-users", label: t("common.members"), to: `/rooms/${roomId.value}/members` },
]);
</script>

<template>
  <div class="min-h-screen bg-default font-sans text-default">
    <UHeader to="/rooms" :toggle="false" :ui="{ left: 'min-w-0 flex-1', right: 'shrink-0' }">
      <template #left>
        <NuxtLink to="/rooms" class="pr-2.5 text-xl font-bold text-highlighted"> Tracker </NuxtLink>

        <USeparator v-if="hasRoom || isAccount" orientation="vertical" class="h-8" />

        <RoomSwitcher />
        <span v-if="isAccount" class="hidden text-sm text-muted sm:block">
          {{ $t("common.account_settings") }}
        </span>
      </template>

      <UNavigationMenu
        v-if="hasRoom"
        :items="navItems"
        color="primary"
        variant="link"
        highlight
        class="hidden lg:flex"
        :ui="{ link: 'px-2.5 py-1.5', linkLeadingIcon: 'size-4' }"
      />

      <template #right>
        <LanguageSwitcher />

        <UButton
          icon="i-lucide-user"
          to="/account"
          color="neutral"
          variant="ghost"
          :aria-label="$t('common.account')"
        />

        <UColorModeButton color="neutral" variant="ghost" />

        <UButton
          icon="i-lucide-log-out"
          color="neutral"
          variant="ghost"
          :aria-label="$t('common.sign_out')"
          @click="onSignOut()"
        />
      </template>
    </UHeader>

    <UMain class="pt-8 sm:pt-12" :class="hasRoom ? 'pb-24 sm:pb-28 lg:pb-12' : 'pb-8 sm:pb-12'">
      <AuthEmailVerificationBanner class="mb-6" />

      <slot />
    </UMain>

    <nav
      v-if="hasRoom"
      :aria-label="$t('common.room_navigation')"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-default bg-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div class="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
        <template v-for="(item, index) in navItems" :key="item.to">
          <NuxtLink v-slot="{ href, navigate, isActive }" :to="item.to" custom>
            <a
              :href="href ?? undefined"
              :aria-current="isActive ? 'page' : undefined"
              class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-primary motion-safe:transition-transform motion-safe:active:scale-90"
              :class="isActive ? 'text-primary' : 'text-dimmed hover:text-default'"
              @click="navigate"
            >
              <UIcon :name="item.icon" class="size-5 shrink-0" aria-hidden="true" />
              <span
                class="text-[10px] leading-none tracking-tight min-[360px]:text-xs"
                :class="isActive ? 'font-bold' : 'font-medium'"
                >{{ item.label }}</span
              >
            </a>
          </NuxtLink>

          <div v-if="index === 1" class="-mt-6 flex items-center justify-center">
            <UButton
              :to="`/rooms/${roomId}/entries?new=true`"
              icon="i-lucide-plus"
              :aria-label="$t('common.add_new_bill')"
              class="size-12 justify-center rounded-full border-4 border-default p-0 text-highlighted shadow-md motion-safe:transition-transform motion-safe:active:scale-90"
              :ui="{ leadingIcon: 'size-6' }"
            />
          </div>
        </template>
      </div>
    </nav>
  </div>
</template>
