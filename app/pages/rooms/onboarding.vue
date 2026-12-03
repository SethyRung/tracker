<script setup lang="ts">
definePageMeta({
  layout: "room",
});

const { t } = useI18n();

useHead({ title: () => `${t("onboarding.setup_title")} · Tracker` });

const slides = [
  {
    icon: "i-lucide-receipt-text",
    accent: "i-lucide-house",
    title: "onboarding.bills_title",
    description: "onboarding.bills_description",
  },
  {
    icon: "i-lucide-users-round",
    accent: "i-lucide-arrow-left-right",
    title: "onboarding.split_title",
    description: "onboarding.split_description",
  },
  {
    icon: "i-lucide-house",
    accent: "i-lucide-key-round",
    title: "onboarding.setup_title",
    description: "onboarding.setup_description",
  },
];

const carousel = useTemplateRef("carousel");
const primaryAction = useTemplateRef("primaryAction");
const activeStep = ref(0);
const lastStep = slides.length - 1;
const isLastStep = computed(() => activeStep.value === lastStep);
const createOpen = ref(false);
const joinOpen = ref(false);

function skipIntro() {
  carousel.value?.emblaApi?.scrollTo(lastStep, true);
  primaryAction.value?.$el.focus();
}

function advance() {
  if (isLastStep.value) {
    createOpen.value = true;
    return;
  }

  carousel.value?.emblaApi?.scrollNext();
}
</script>

<template>
  <div class="flex min-h-screen flex-col py-4">
    <UCarousel
      ref="carousel"
      :items="slides"
      :breakpoints="{ '(prefers-reduced-motion: reduce)': { duration: 0 } }"
      dots
      :ui="{
        root: 'flex-1 flex flex-col',
        viewport: 'flex flex-1 flex-col',
        container: 'ms-0 flex-1 touch-pan-y items-stretch',
        item: 'flex px-4',
        dots: 'static gap-0',
        dot: 'relative h-11 w-10 rounded-lg bg-transparent before:absolute before:inset-0 before:m-auto before:size-2.5 before:rounded-full before:bg-inverted/60 data-[state=active]:bg-transparent data-[state=active]:before:w-4 data-[state=active]:before:bg-primary',
      }"
      @select="activeStep = $event"
    >
      <template #default="{ item, index }">
        <div class="m-auto max-w-sm py-8 text-center">
          <div
            class="relative mx-auto grid size-28 place-items-center rounded-3xl bg-muted text-highlighted"
          >
            <UIcon :name="item.icon" class="size-15 -translate-2" />
            <span
              class="absolute inset-e-3 bottom-3 grid size-10 place-items-center rounded-md bg-muted"
            >
              <UIcon :name="item.accent" class="size-8" />
            </span>
          </div>
          <h1 class="mt-6 font-serif text-3xl font-bold text-balance text-highlighted sm:text-4xl">
            {{ $t(item.title) }}
          </h1>
          <p class="mt-3 text-base text-pretty text-muted">{{ $t(item.description) }}</p>
        </div>
      </template>
    </UCarousel>

    <div class="space-y-3 px-4">
      <UButton
        ref="primaryAction"
        :label="$t(isLastStep ? 'rooms.create_room' : 'onboarding.next')"
        :icon="isLastStep ? 'i-lucide-plus' : undefined"
        :trailing-icon="isLastStep ? undefined : 'i-lucide-arrow-right'"
        size="xl"
        block
        class="min-h-13"
        :ui="{ trailingIcon: 'ms-0' }"
        @click="advance"
      />
      <UButton
        v-if="isLastStep"
        :label="$t('rooms.join_room')"
        icon="i-lucide-ticket"
        size="xl"
        color="neutral"
        variant="outline"
        block
        class="min-h-13"
        @click="joinOpen = true"
      />
      <div v-else class="h-13" />
    </div>

    <CreateRoom v-model:open="createOpen" />
    <JoinRoom v-model:open="joinOpen" />
  </div>
</template>
