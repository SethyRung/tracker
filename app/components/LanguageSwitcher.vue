<script setup lang="ts">
const { locale, setLocale } = useI18n();

async function switchLanguage() {
  await setLocale(locale.value === "km" ? "en" : "km");
  window.location.reload();
}
</script>

<template>
  <UButton
    color="neutral"
    variant="ghost"
    :label="locale === 'km' ? 'English' : 'ខ្មែរ'"
    :lang="locale === 'km' ? 'en' : 'km'"
    @click="switchLanguage"
  />
</template>
