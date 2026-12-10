<script setup lang="ts">
import type { ApiResponse } from "#shared/types/response";
import {
  KHQR_IMAGE_TYPES,
  MAX_KHQR_IMAGE_BYTES,
  MAX_KHQR_IMAGE_MB,
} from "#shared/utils/khqr-image";

const { roomId } = defineProps<{ roomId: string }>();
const open = defineModel<boolean>("open", { required: true });
const { user } = useUserSession();
const { t } = useI18n();
const toast = useToast();

const slideoverUi = {
  ...fullscreenSlideoverUi,
  header: `${fullscreenSlideoverUi.header} border-b border-default bg-default`,
  body: `${fullscreenSlideoverUi.body} bg-muted`,
  footer: `${fullscreenSlideoverUi.footer} border-t border-default bg-default`,
};

const { members, status, refresh } = useRoomKhqrMembers(roomId, open);
const self = computed(() => members.value?.find((member) => member.userId === user.value?.id));
const selfName = computed(() =>
  getMemberDisplayName(self.value, user.value?.name || t("common.member")),
);
const selfAvatar = computed(() => ({
  src: self.value?.avatarUrl || undefined,
  text: payerInitials(selfName.value),
}));

const preview = shallowRef<File>();
const previewUrl = useObjectUrl(preview);
const checkingImage = ref(false);
const saving = ref(false);
const removing = ref(false);
const removeDrawerOpen = ref(false);
useOverlayBack(removeDrawerOpen);
const errorMessage = ref("");
const imagePath = computed(() =>
  open.value && self.value ? `/api/rooms/${roomId}/khqr/${self.value.id}` : undefined,
);
const { saved, savedUrl, loadStatus, reloadImage } = useRoomKhqrImage(imagePath);
const isLoading = computed(() => status.value === "pending" || loadStatus.value === "loading");
const shareFile = computed(() => {
  if (saved.value) {
    const extension = saved.value.type === "image/png" ? "png" : "jpg";
    return new File([saved.value], `KHQR.${extension}`, { type: saved.value.type });
  }
});
const canShare = computed(
  () =>
    !!shareFile.value &&
    typeof navigator.share === "function" &&
    !!navigator.canShare?.({ files: [shareFile.value] }),
);
const title = computed(() => t(preview.value ? "khqr.preview" : "dashboard.receive"));

watch(open, () => {
  preview.value = undefined;
  removeDrawerOpen.value = false;
  errorMessage.value = "";
});

function invalidImageMessage() {
  return t("khqr.invalid_image", { size: MAX_KHQR_IMAGE_MB });
}

async function chooseImage(file?: File | null) {
  if (!file || saving.value || checkingImage.value) {
    return;
  }

  errorMessage.value = "";
  if (file.size > MAX_KHQR_IMAGE_BYTES || !KHQR_IMAGE_TYPES.includes(file.type)) {
    errorMessage.value = invalidImageMessage();
    return;
  }

  checkingImage.value = true;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (open.value) {
      preview.value = file;
    }
  } catch {
    if (open.value) {
      errorMessage.value = invalidImageMessage();
    }
  } finally {
    URL.revokeObjectURL(url);
    checkingImage.value = false;
  }
}

async function saveImage() {
  if (!open.value || !imagePath.value || !preview.value || saving.value) {
    return;
  }
  const file = preview.value;

  saving.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<ApiResponse<{ ok: boolean }>>(imagePath.value, {
      method: "PUT",
      body: file,
    });
    if (!isSuccessResponse(result)) {
      errorMessage.value = invalidImageMessage();
      return;
    }
    saved.value = file;
    preview.value = undefined;
    toast.add({ title: t("khqr.saved"), color: "success" });
  } catch {
    errorMessage.value = t("khqr.save_error");
  } finally {
    saving.value = false;
  }
}

async function shareImage() {
  if (!canShare.value || !shareFile.value) {
    return;
  }
  try {
    await navigator.share({ files: [shareFile.value] });
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      toast.add({ title: t("khqr.share_error"), color: "error" });
    }
  }
}

async function removeImage() {
  if (!open.value || !imagePath.value || !saved.value || removing.value) {
    return;
  }

  removing.value = true;
  errorMessage.value = "";
  try {
    const result = await $fetch<ApiResponse<{ ok: boolean }>>(imagePath.value, {
      method: "DELETE",
    });
    if (!isSuccessResponse(result)) {
      errorMessage.value = t("khqr.remove_error");
      removeDrawerOpen.value = false;
      return;
    }
    saved.value = undefined;
    removeDrawerOpen.value = false;
    toast.add({ title: t("khqr.removed"), color: "success" });
  } catch {
    errorMessage.value = t("khqr.remove_error");
    removeDrawerOpen.value = false;
  } finally {
    removing.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :dismissible="!saving && !checkingImage && !removing"
    :close="{ icon: 'i-lucide-chevron-left', disabled: saving || checkingImage || removing }"
    :ui="slideoverUi"
  >
    <template #body>
      <div class="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center gap-4">
        <RoomKhqrCard v-if="isLoading" loading />

        <div
          v-else-if="!members || !self || loadStatus === 'error'"
          class="w-full space-y-4 rounded-2xl border border-default bg-default p-6 text-center"
        >
          <div class="mx-auto grid size-12 place-items-center rounded-full bg-error/10 text-error">
            <UIcon name="i-lucide-circle-alert" class="size-6" />
          </div>
          <p class="text-sm font-medium text-highlighted">{{ $t("khqr.load_error") }}</p>
          <UButton
            variant="outline"
            color="neutral"
            :label="$t('common.try_again')"
            @click="loadStatus === 'error' ? reloadImage++ : refresh()"
          />
        </div>

        <template v-else-if="previewUrl || savedUrl">
          <RoomKhqrCard
            :name="selfName"
            :avatar="selfAvatar"
            :badge="$t(preview ? 'khqr.preview_badge' : 'khqr.your_khqr')"
            :badge-color="preview ? 'warning' : 'neutral'"
            :image-url="previewUrl || savedUrl"
          />
          <p v-if="!preview" class="text-center text-xs text-muted">
            {{ $t(canShare ? "khqr.show_or_share" : "khqr.scan_in_person") }}
          </p>
        </template>

        <div
          v-else
          class="w-full rounded-2xl border border-dashed border-accented bg-default px-6 py-10 text-center"
        >
          <div
            class="mx-auto mb-4 grid size-16 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <UIcon name="i-lucide-qr-code" class="size-8" />
          </div>
          <h2 class="text-lg font-semibold text-highlighted">{{ $t("khqr.add") }}</h2>
          <p class="mt-1 text-sm text-muted">{{ $t("khqr.image_source") }}</p>
        </div>

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </div>

      <UDrawer
        v-model:open="removeDrawerOpen"
        fixed
        :dismissible="!removing"
        :ui="{
          content: 'rounded-t-2xl',
          container: 'mx-auto max-w-sm pb-[max(1rem,env(safe-area-inset-bottom))]',
        }"
      >
        <template #body>
          <div class="flex items-start gap-3">
            <div class="grid size-10 shrink-0 place-items-center rounded-lg bg-error/10 text-error">
              <UIcon name="i-lucide-trash-2" class="size-5" />
            </div>
            <div class="min-w-0 space-y-1">
              <p class="text-base font-bold text-highlighted">
                {{ $t("khqr.remove_question") }}
              </p>
              <p class="text-sm text-muted">{{ $t("khqr.remove_description") }}</p>
            </div>
          </div>
        </template>

        <template #footer>
          <UButton
            :label="$t('khqr.remove')"
            color="error"
            size="lg"
            block
            :loading="removing"
            class="min-h-12"
            @click="removeImage"
          />
          <UButton
            :label="$t('common.cancel')"
            color="neutral"
            variant="ghost"
            size="lg"
            block
            :disabled="removing"
            class="min-h-11"
            @click="removeDrawerOpen = false"
          />
        </template>
      </UDrawer>
    </template>

    <template v-if="isLoading" #footer>
      <div class="mx-auto flex w-full max-w-sm gap-2">
        <USkeleton class="h-11 flex-1 rounded-lg" />
        <USkeleton class="h-11 flex-1 rounded-lg" />
      </div>
    </template>

    <template v-else-if="loadStatus === 'ready' && status !== 'pending' && self" #footer>
      <UFileUpload
        v-slot="{ open: openFilePicker }"
        :accept="KHQR_IMAGE_TYPES.join(',')"
        :aria-label="$t('khqr.upload')"
        :disabled="saving || checkingImage"
        :dropzone="false"
        :preview="false"
        reset
        class="mx-auto w-full max-w-sm space-y-2.5 text-center"
        @update:model-value="chooseImage"
      >
        <template v-if="preview">
          <p class="text-xs text-muted">{{ $t("khqr.room_disclosure") }}</p>
          <UButton
            block
            :label="$t('khqr.save')"
            :loading="saving"
            :disabled="checkingImage"
            class="min-h-11"
            @click="saveImage"
          />
          <div class="flex flex-wrap justify-center gap-2">
            <UButton
              :label="$t('khqr.choose_another')"
              variant="ghost"
              color="neutral"
              :disabled="saving || checkingImage"
              class="min-h-11"
              @click="openFilePicker()"
            />
            <UButton
              :label="$t('common.cancel')"
              variant="ghost"
              color="neutral"
              :disabled="saving || checkingImage"
              class="min-h-11"
              @click="
                preview = undefined;
                errorMessage = '';
              "
            />
          </div>
        </template>

        <template v-else-if="saved">
          <UButton
            v-if="canShare"
            block
            icon="i-lucide-share-2"
            :label="$t('khqr.share')"
            :disabled="checkingImage || removing"
            class="min-h-11"
            @click="shareImage"
          />
          <UButton
            block
            color="neutral"
            variant="outline"
            icon="i-lucide-upload"
            :label="$t('khqr.replace')"
            :loading="checkingImage"
            :disabled="removing"
            class="min-h-11"
            @click="openFilePicker()"
          />
          <UButton
            block
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            :label="$t('khqr.remove')"
            :disabled="checkingImage || removing"
            class="min-h-11"
            @click="removeDrawerOpen = true"
          />
        </template>

        <UButton
          v-else
          block
          icon="i-lucide-upload"
          :label="$t('khqr.upload')"
          :loading="checkingImage"
          class="min-h-11"
          @click="openFilePicker()"
        />
      </UFileUpload>
    </template>
  </USlideover>
</template>
