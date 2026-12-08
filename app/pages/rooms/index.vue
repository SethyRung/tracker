<script setup lang="ts">
useHead({ title: "Home · Tracker" });

definePageMeta({
  layout: "room",
});

const { t, locale, setLocale } = useI18n();

function switchLanguage() {
  setLocale(locale.value === "km" ? "en" : "km");
}

const { rooms, status, refresh } = useRoomMemberships();
const query = ref("");

const filteredRooms = computed(() => {
  const search = query.value.trim().toLowerCase();
  return rooms.value.filter((room) => room.name.toLowerCase().includes(search));
});

function roomDetails(room: (typeof rooms.value)[number]) {
  const currencies = [room.usdEnabled ? "USD" : null, room.khrEnabled ? "KHR" : null].filter(
    Boolean,
  );

  const ledger =
    currencies.length === 1
      ? t("rooms.currency_only", { currency: currencies[0] })
      : currencies.join(" + ");

  return [t("rooms.member_count", room.memberCount), ledger].filter(Boolean).join(" · ");
}
</script>

<template>
  <div class="relative h-screen overflow-y-auto">
    <div class="sticky top-0 z-10 flex justify-end bg-default p-4">
      <UTheme
        :props="{
          button: {
            size: 'xl',
            color: 'neutral',
            variant: 'ghost',
            square: true,
          },
        }"
      >
        <UButton icon="i-lucide-languages" @click="switchLanguage" />
        <UButton icon="i-lucide-square-pen" />
        <UButton icon="i-lucide-square-plus" />
      </UTheme>
    </div>

    <div class="px-4">
      <div class="max-w-xl space-y-1">
        <p class="font-sans text-xs tracking-wider text-toned uppercase">
          {{ $t("rooms.households") }}
        </p>

        <h1 class="font-serif text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
          {{ $t("rooms.choose_a_room") }}
        </h1>
      </div>

      <div class="mt-6 max-w-xl space-y-4 pb-6">
        <UInput
          v-model="query"
          type="search"
          icon="i-lucide-search"
          color="neutral"
          size="lg"
          :placeholder="$t('common.search')"
          class="w-full"
          :ui="{ base: 'min-h-11 placeholder:text-muted', leadingIcon: 'text-muted' }"
        />

        <ul
          v-if="filteredRooms.length"
          class="divide-y divide-default rounded-lg border border-default bg-default"
        >
          <li
            v-for="room in filteredRooms"
            :key="room.id"
            class="first:rounded-t-lg last:rounded-b-lg"
          >
            <NuxtLink
              :to="`/rooms/${room.id}`"
              class="flex min-h-17 items-center gap-3 rounded-[inherit] px-3 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-elevated"
            >
              <UAvatar
                :text="[...room.name.trim()][0]?.toUpperCase() || '?'"
                size="xl"
                :ui="{ root: 'rounded-lg', fallback: 'font-semibold text-highlighted' }"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p class="min-w-0 font-semibold wrap-anywhere text-highlighted">
                    {{ room.name }}
                  </p>
                  <RoomRoleBadge :role="room.role" />
                </div>
                <p class="text-sm text-muted">{{ roomDetails(room) }}</p>
              </div>
              <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </NuxtLink>
          </li>
        </ul>

        <div
          v-else-if="status === 'pending'"
          class="divide-y divide-default rounded-lg border border-default"
        >
          <div
            v-for="titleWidth in ['w-3/5', 'w-1/2', 'w-2/5']"
            :key="titleWidth"
            class="flex min-h-17 items-center gap-3 px-3 py-3"
          >
            <USkeleton class="size-10 shrink-0 rounded-lg motion-reduce:animate-none" />

            <div class="min-w-0 flex-1 space-y-2">
              <USkeleton class="h-4 max-w-40 motion-reduce:animate-none" :class="titleWidth" />
              <USkeleton class="h-3 w-4/5 max-w-52 motion-reduce:animate-none" />
            </div>

            <USkeleton class="size-5 shrink-0 motion-reduce:animate-none" />
          </div>
        </div>

        <div v-else-if="status === 'error'" class="space-y-2 rounded-lg border border-default p-4">
          <p class="text-sm text-muted">{{ $t("common.could_not_load") }}</p>

          <UButton color="neutral" variant="outline" @click="refresh()">
            {{ $t("common.try_again") }}
          </UButton>
        </div>

        <div v-else class="space-y-2 rounded-lg border border-default p-4">
          <p class="text-sm text-muted">
            {{ $t(rooms.length ? "common.no_results" : "rooms.no_rooms_yet") }}
          </p>
          <UButton
            v-if="!rooms.length"
            to="/rooms/onboarding"
            color="neutral"
            variant="outline"
            class="min-h-11"
          >
            {{ $t("onboarding.setup_title") }}
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>
