<script setup lang="ts">
const password = defineModel<string>();
const { t } = useI18n();
const showPassword = ref(false);

const props = defineProps<{
  confirmation?: boolean;
  autocomplete?: "current-password" | "new-password";
}>();

const toggleLabel = computed(() => {
  if (props.confirmation) {
    return t(showPassword.value ? "auth.hide_confirm_password" : "auth.show_confirm_password");
  }
  return t(showPassword.value ? "auth.hide_password" : "auth.show_password");
});
</script>

<template>
  <UInput
    v-model="password"
    :type="showPassword ? 'text' : 'password'"
    :autocomplete="autocomplete ?? 'new-password'"
    class="[&>input]:pe-12"
    :ui="{ trailing: 'pe-0.5' }"
  >
    <template #trailing>
      <UButton
        :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        :label="toggleLabel"
        :ui="{ label: 'sr-only' }"
        color="neutral"
        variant="ghost"
        type="button"
        :block="false"
        class="size-11 min-h-11 justify-center"
        @click="showPassword = !showPassword"
      />
    </template>
  </UInput>
</template>
