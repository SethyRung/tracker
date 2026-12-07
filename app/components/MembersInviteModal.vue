<script setup lang="ts">
import { z } from "zod";

const { t } = useI18n();

const props = defineProps<{ roomId: string }>();
const open = defineModel<boolean>("open", { default: false });
const formId = useId();

const toast = useToast();
const { rooms } = useRoomMemberships();
const room = computed(() => rooms.value.find((item) => item.id === props.roomId) ?? null);
const roomName = computed(() => room.value?.name ?? "");

const tab = ref<"link" | "email">("link");
const loading = ref(false);
const rotating = ref(false);
const submitting = ref(false);
const copied = ref(false);
const canShare = ref(false);

onMounted(() => {
  canShare.value = typeof navigator.share === "function";
});

const joinUrl = ref("");
const expiresAt = ref("");

type EmailRow = { id: number; email: string };
let nextRowId = 1;
function blankRow(): EmailRow {
  return { id: nextRowId++, email: "" };
}

const emails = ref<Array<EmailRow>>([blankRow()]);

const emailSchema = z.email();

function isValidEmail(value: string | undefined) {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 && emailSchema.safeParse(trimmed).success;
}

const readyEmails = computed(() => {
  const seen = new Set<string>();
  const result: Array<string> = [];
  for (const row of emails.value) {
    const value = row.email.trim();
    if (!isValidEmail(value)) {
      continue;
    }
    const key = value.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(value);
  }
  return result;
});

const readyCount = computed(() => readyEmails.value.length);
const hasInvalid = computed(() =>
  emails.value.some((row) => {
    const value = row.email.trim();
    return value.length > 0 && !isValidEmail(value);
  }),
);

const sendLabel = computed(() => {
  return readyCount.value
    ? t("members.send_invite_count", readyCount.value)
    : t("members.send_invites");
});

const validityLabel = computed(() => {
  const days = Math.max(1, Math.ceil(toDayJS(expiresAt.value).diff(now(), "day", true)));
  return t("members.link_validity", days);
});

const tabItems = computed(() => [
  { label: t("members.share_link"), value: "link", slot: "link" },
  {
    label: t("members.email_invites"),
    value: "email",
    slot: "email",
    badge: readyCount.value > 0 ? readyCount.value : undefined,
  },
]);

const storageKey = computed(() => `tracker.invite-link.${props.roomId}`);

function readStoredLink() {
  if (!import.meta.client) {
    return null;
  }
  try {
    const raw =
      sessionStorage.getItem(storageKey.value) ??
      sessionStorage.getItem(`tricker.invite-link.${props.roomId}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { joinUrl?: string; expiresAt?: string };
    if (!parsed.joinUrl || !parsed.expiresAt) {
      return null;
    }
    if (!toDayJS(parsed.expiresAt).isAfter(toDayJS(new Date().toISOString()))) {
      return null;
    }
    return { joinUrl: parsed.joinUrl, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

function applyLink(link: { joinUrl: string; expiresAt: string }) {
  joinUrl.value = new URL(link.joinUrl, location.origin).href;
  expiresAt.value = link.expiresAt;
  try {
    sessionStorage.setItem(storageKey.value, JSON.stringify(link));
  } catch {
    // The link stays usable when browser storage is blocked.
  }
}

function resetEmails() {
  emails.value = [blankRow()];
  copied.value = false;
  tab.value = "link";
}

function addEmail() {
  if (emails.value.length >= 20) {
    return;
  }
  emails.value.push(blankRow());
}

function removeEmail(id: number) {
  const [first] = emails.value;
  if (first && emails.value.length === 1) {
    first.email = "";
    return;
  }
  emails.value = emails.value.filter((row) => row.id !== id);
}

function rowError(email: string) {
  const value = email.trim();
  if (!value || isValidEmail(value)) {
    return;
  }
  return t("common.enter_a_valid_email");
}

async function createInviteLink() {
  if (loading.value) {
    return;
  }
  const stored = readStoredLink();
  if (stored) {
    applyLink(stored);
    return;
  }

  joinUrl.value = "";
  loading.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.roomId}/invite-links/create`, { method: "POST" });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    applyLink(res.data);
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      description: getErrorMessage(error, t("members.could_not_create_invite_link")),
    });
  } finally {
    loading.value = false;
  }
}

async function rotateLink() {
  if (rotating.value || loading.value) {
    return;
  }
  rotating.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.roomId}/invite-links/rotate`, { method: "POST" });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }
    applyLink(res.data);
    copied.value = false;
    toast.add({
      icon: "i-lucide-circle-check",
      title: t("members.invite_link_rotated"),
      description: t("members.previous_unused_links_no_longer_work"),
      color: "success",
    });
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      description: error instanceof Error ? error.message : "Could not rotate the invite link.",
    });
  } finally {
    rotating.value = false;
  }
}

async function copyLink() {
  if (!joinUrl.value) {
    return;
  }
  try {
    await navigator.clipboard.writeText(joinUrl.value);
    copied.value = true;
    toast.add({ icon: "i-lucide-circle-check", title: t("common.copied"), color: "success" });
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.could_not_copy"),
      description: t("members.select_the_link_and_copy_it_manually"),
    });
  }
}

async function shareLink() {
  if (!joinUrl.value) {
    return;
  }
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: t("members.join_room", { room: roomName.value }),
        url: joinUrl.value,
      });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
    }
  }
  await copyLink();
}

function formatEmails(values: Array<string>, max = 4) {
  if (values.length <= max) {
    return values.join(", ");
  }
  return `${values.slice(0, max).join(", ")} and ${values.length - max} more`;
}

async function onSubmit() {
  if (submitting.value) {
    return;
  }
  if (hasInvalid.value || readyCount.value === 0) {
    return;
  }

  submitting.value = true;
  try {
    const res = await $fetch(`/api/rooms/${props.roomId}/invite-links/send`, {
      method: "POST",
      body: { emails: readyEmails.value },
    });
    if (!isSuccessResponse(res)) {
      throw new Error(res.status.message);
    }

    const successful = res.data.filter((row) => row.emailSent).map((row) => row.email);
    const failed = res.data.filter((row) => !row.emailSent).map((row) => row.email);

    if (successful.length === 0) {
      toast.add({
        color: "error",
        icon: "i-lucide-circle-x",
        title: t("members.no_invites_sent"),
        description: failed.length > 0 ? `Failed: ${formatEmails(failed)}` : t("common.try_again"),
      });
      return;
    }

    if (failed.length > 0) {
      const failedEmails = new Set(failed.map((email) => email.toLowerCase()));
      emails.value = emails.value.filter((row) => failedEmails.has(row.email.trim().toLowerCase()));
      toast.add({
        color: "warning",
        icon: "i-lucide-triangle-alert",
        title: t("members.some_invites_failed"),
        description: `Sent to ${formatEmails(successful)}. Failed: ${formatEmails(failed)}`,
      });
      return;
    }

    toast.add({
      color: "success",
      icon: "i-lucide-circle-check",
      title: t("members.invites_sent"),
      description: formatEmails(successful),
    });
    open.value = false;
  } catch (error) {
    toast.add({
      icon: "i-lucide-circle-x",
      title: t("common.error"),
      description: error instanceof Error ? error.message : "Could not send invites.",
    });
  } finally {
    submitting.value = false;
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen && import.meta.client) {
      void createInviteLink();
    }
    if (!isOpen) {
      resetEmails();
    }
  },
  { immediate: true },
);
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.invite_roommates')"
    fullscreen
    close-icon="i-lucide-chevron-left"
    :dismissible="!submitting && !rotating"
    :close="{ disabled: submitting || rotating }"
    :ui="fullscreenModalUi"
  >
    <template #body>
      <UTabs
        v-model="tab"
        :items="tabItems"
        variant="pill"
        size="lg"
        class="mx-auto w-full max-w-xl"
        :ui="{
          list: 'w-full border border-default bg-default p-0',
          indicator: 'inset-y-0 bg-primary/10',
          trigger:
            'min-h-11 min-w-0 flex-1 justify-center whitespace-normal data-[state=active]:text-primary',
        }"
      >
        <template #link>
          <div class="space-y-4 pt-4">
            <p class="text-sm text-toned">{{ $t("members.invite_to_room", { room: roomName }) }}</p>

            <div class="space-y-3 rounded-xl border border-default p-4">
              <div>
                <p class="font-semibold text-highlighted">{{ $t("members.invite_link") }}</p>
                <p v-if="joinUrl" class="text-sm text-muted">{{ validityLabel }}</p>
              </div>

              <div v-if="loading" class="space-y-2">
                <USkeleton class="h-5 w-3/4 motion-reduce:animate-none" />
                <p class="text-sm text-muted">{{ $t("members.generating_link") }}</p>
              </div>
              <div v-else-if="!joinUrl" class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm text-error">
                  {{ $t("members.could_not_create_invite_link") }}
                </p>
                <UButton
                  :label="$t('common.try_again')"
                  variant="outline"
                  @click="createInviteLink"
                />
              </div>
              <div v-else class="flex items-center gap-2">
                <UInput
                  :model-value="joinUrl"
                  :aria-label="$t('members.invite_link')"
                  variant="none"
                  readonly
                  class="min-w-0 flex-1"
                  :ui="{ base: 'min-h-11 truncate px-0' }"
                />
                <UButton
                  v-if="canShare"
                  :label="$t(copied ? 'common.copied' : 'members.copy_link')"
                  color="neutral"
                  variant="outline"
                  :disabled="rotating"
                  class="min-h-11 shrink-0"
                  @click="copyLink"
                />
              </div>
            </div>

            <template v-if="joinUrl">
              <p class="text-sm wrap-anywhere text-muted">
                {{ $t("members.anyone_with_link_can_join_room", { room: roomName }) }}
              </p>
              <div class="space-y-1.5">
                <UButton
                  icon="i-lucide-refresh-cw"
                  :label="$t('members.rotate_link')"
                  color="neutral"
                  variant="outline"
                  :loading="rotating"
                  class="min-h-11"
                  @click="rotateLink"
                />
                <p class="text-xs text-muted">{{ $t("members.rotate_link_help") }}</p>
              </div>
            </template>
          </div>
        </template>

        <template #email>
          <form :id="formId" class="space-y-4 pt-4" @submit.prevent="onSubmit">
            <p class="text-sm font-medium text-highlighted">{{ $t("members.invite_by_email") }}</p>

            <div class="space-y-2">
              <div v-for="row in emails" :key="row.id" class="flex items-start gap-2">
                <UFormField :error="rowError(row.email)" class="min-w-0 flex-1">
                  <UInput
                    v-model="row.email"
                    type="email"
                    icon="i-lucide-mail"
                    :aria-label="$t('common.email')"
                    :disabled="submitting"
                    placeholder="name@example.com"
                    size="lg"
                    autocomplete="off"
                    :ui="{ root: 'w-full', base: 'min-h-11' }"
                  >
                    <template v-if="isValidEmail(row.email)" #trailing>
                      <UIcon name="i-lucide-circle-check" class="text-success" />
                    </template>
                  </UInput>
                </UFormField>
                <UButton
                  icon="i-lucide-trash"
                  color="error"
                  variant="ghost"
                  :aria-label="$t('members.remove_email')"
                  :disabled="submitting || (emails.length === 1 && !row.email)"
                  class="size-11 justify-center"
                  @click="removeEmail(row.id)"
                />
              </div>
            </div>

            <UButton
              color="primary"
              variant="soft"
              icon="i-lucide-plus"
              :label="$t('members.add_another_email')"
              :disabled="submitting || emails.length >= 20"
              class="min-h-11"
              @click="addEmail"
            />

            <div class="space-y-1.5 rounded-xl border border-default bg-elevated/40 p-3 text-sm">
              <div class="flex items-center justify-between gap-3 text-muted">
                <span>{{ $t("members.role_on_join") }}</span>
                <span class="font-medium text-highlighted">{{ $t("common.member") }}</span>
              </div>
              <div class="flex items-center justify-between gap-3 text-muted">
                <span>{{ $t("members.invite_expires") }}</span>
                <span class="font-sans text-highlighted">{{ $t("members.7_days") }}</span>
              </div>
            </div>
          </form>
        </template>
      </UTabs>
    </template>

    <template #footer>
      <UButton
        v-if="tab === 'email'"
        type="submit"
        :form="formId"
        icon="i-lucide-send"
        :label="sendLabel"
        block
        size="lg"
        class="mx-auto min-h-11 max-w-xl"
        :loading="submitting"
        :disabled="readyCount === 0 || hasInvalid"
      />
      <UButton
        v-else
        :icon="canShare ? 'i-lucide-share' : 'i-lucide-copy'"
        :label="
          $t(canShare ? 'members.share_link' : copied ? 'common.copied' : 'members.copy_link')
        "
        :disabled="!joinUrl || rotating"
        :loading="loading"
        block
        size="lg"
        class="mx-auto min-h-11 max-w-xl"
        @click="shareLink"
      />
    </template>
  </UModal>
</template>
