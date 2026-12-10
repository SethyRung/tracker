<script setup lang="ts">
const { roomId, roomName, initialMemberId, transferAmount } = defineProps<{
  roomId: string;
  roomName?: string;
  initialMemberId?: string;
  transferAmount?: string;
}>();
const open = defineModel<boolean>("open", { required: true });
const { user } = useUserSession();
const { t } = useI18n();

const slideoverUi = {
  ...fullscreenSlideoverUi,
  header: `${fullscreenSlideoverUi.header} border-b border-default bg-default`,
  body: `${fullscreenSlideoverUi.body} bg-muted`,
  footer: `${fullscreenSlideoverUi.footer} border-t border-default bg-default`,
};

const { members, status, refresh } = useRoomKhqrMembers(roomId, open);
const memberItems = computed(() =>
  (members.value ?? [])
    .filter((member) => member.userId && member.userId !== user.value?.id)
    .map((member) => {
      const label = getMemberDisplayName(member, t("common.member"));
      return {
        label,
        value: member.id,
        avatar: { src: member.avatarUrl || undefined, text: payerInitials(label) },
      };
    }),
);

const selected = ref<string>();
const appliedInitialTarget = ref(false);
const selectedMember = computed(() =>
  memberItems.value.find((member) => member.value === selected.value),
);
const activeTransferAmount = computed(() =>
  transferAmount && selected.value && selected.value === initialMemberId
    ? transferAmount
    : undefined,
);
const imagePath = computed(() =>
  open.value && selected.value ? `/api/rooms/${roomId}/khqr/${selected.value}` : undefined,
);
const { saved, savedUrl, loadStatus, reloadImage } = useRoomKhqrImage(imagePath);

watch(
  [open, memberItems, () => initialMemberId],
  ([isOpen, items, targetId]) => {
    if (!isOpen) {
      selected.value = undefined;
      appliedInitialTarget.value = false;
      return;
    }
    if (!items.length) {
      return;
    }
    if (
      targetId &&
      !appliedInitialTarget.value &&
      items.some((member) => member.value === targetId)
    ) {
      selected.value = targetId;
      appliedInitialTarget.value = true;
      return;
    }
    if (!selected.value || !items.some((member) => member.value === selected.value)) {
      selected.value = items[0]?.value;
    }
  },
  { immediate: true },
);

function saveImageToDevice() {
  if (!saved.value || !savedUrl.value) {
    return;
  }
  const extension = saved.value.type === "image/png" ? "png" : "jpg";
  const slug = (selectedMember.value?.label || "khqr")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
  const link = document.createElement("a");
  link.href = savedUrl.value;
  link.download = `KHQR-${slug || "roommate"}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="$t('dashboard.send')"
    :close="{ icon: 'i-lucide:chevron-left' }"
    :ui="slideoverUi"
  >
    <template #body>
      <div class="mx-auto flex min-h-full w-full max-w-sm flex-col gap-5">
        <div v-if="status === 'pending' && !members" class="space-y-2">
          <p class="text-xs font-medium text-muted">{{ $t("khqr.roommate") }}</p>
          <div class="flex gap-2 overflow-hidden">
            <USkeleton v-for="i in 3" :key="i" class="h-10 w-24 shrink-0 rounded-full" />
          </div>
        </div>

        <div v-else-if="memberItems.length" class="space-y-2">
          <p class="text-xs font-medium text-muted">{{ $t("khqr.roommate") }}</p>
          <div class="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              v-for="member in memberItems"
              :key="member.value"
              type="button"
              class="flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors"
              :class="
                selected === member.value
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-default bg-default text-default hover:bg-elevated'
              "
              @click="selected = member.value"
            >
              <UAvatar :src="member.avatar.src" :text="member.avatar.text" size="2xs" />
              <span class="max-w-28 truncate">{{ member.label }}</span>
            </button>
          </div>
        </div>

        <div class="flex flex-1 flex-col items-center justify-center gap-3">
          <RoomKhqrCard v-if="status === 'pending' || loadStatus === 'loading'" loading />

          <div
            v-else-if="!members || loadStatus === 'error'"
            class="w-full space-y-4 rounded-2xl border border-default bg-default p-6 text-center"
          >
            <div
              class="mx-auto grid size-12 place-items-center rounded-full bg-error/10 text-error"
            >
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

          <div v-else-if="!memberItems.length" class="flex flex-col items-center gap-3 text-center">
            <div
              class="grid size-16 place-items-center rounded-2xl border border-default bg-default text-muted"
            >
              <UIcon name="i-lucide-users" class="size-8" />
            </div>
            <div class="space-y-1">
              <h2 class="text-base font-semibold text-highlighted">
                {{ $t("khqr.no_roommates_title") }}
              </h2>
              <p class="max-w-xs text-sm text-muted">{{ $t("khqr.no_roommates") }}</p>
            </div>
          </div>

          <template v-else-if="selectedMember && savedUrl">
            <RoomKhqrCard
              :name="selectedMember.label"
              :subtitle="roomName"
              :avatar="selectedMember.avatar"
              :badge="activeTransferAmount"
              badge-color="primary"
              :image-url="savedUrl"
            />
            <p class="text-center text-xs text-muted">{{ $t("khqr.scan_with_bank_app") }}</p>
          </template>

          <RoomKhqrCard
            v-else-if="selectedMember"
            :name="selectedMember.label"
            :subtitle="roomName"
            :avatar="selectedMember.avatar"
            :badge="activeTransferAmount"
            badge-color="primary"
          >
            <div
              class="mx-auto flex aspect-square max-w-44 flex-col items-center justify-center rounded-xl border border-dashed border-default bg-muted/60 text-dimmed"
            >
              <UIcon name="i-lucide-qr-code" class="size-10 opacity-50" />
            </div>
            <p class="mt-4 text-center text-sm text-muted">{{ $t("khqr.no_code") }}</p>
          </RoomKhqrCard>
        </div>
      </div>
    </template>

    <template v-if="savedUrl && saved && loadStatus === 'ready' && status !== 'pending'" #footer>
      <div class="mx-auto w-full max-w-sm">
        <UButton
          block
          variant="outline"
          color="neutral"
          icon="i-lucide-download"
          :label="$t('khqr.save_image')"
          class="min-h-11"
          @click="saveImageToDevice"
        />
      </div>
    </template>
  </USlideover>
</template>
