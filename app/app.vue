<script setup lang="ts">
import { en, km } from "@nuxt/ui/locale";
import "dayjs/locale/km.js";

const route = useRoute();
const { locale } = useI18n();

const uiLocale = computed(() => (route.path === "/" || locale.value === "en" ? en : km));

useHead({
  htmlAttrs: {
    lang: locale.value,
    dir: "ltr",
  },
  style: [
    {
      key: "locale-fonts",
      innerHTML: computed(() =>
        locale.value === "km"
          ? ':root { --font-sans: "Noto Sans Khmer", sans-serif; --font-serif: "Noto Serif Khmer", serif; }'
          : "",
      ),
    },
  ],
});

const { user } = useUserSession();
const { init } = useOneSignal();
const { init: initPwaInstall } = usePwaInstall();

onMounted(() => {
  initPwaInstall();
  watch(
    () => user.value?.id,
    (id) => {
      if (id) {
        void init(id);
      }
    },
    { immediate: true },
  );
});
</script>

<template>
  <UApp :locale="uiLocale">
    <NuxtLoadingIndicator color="primary" />

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
