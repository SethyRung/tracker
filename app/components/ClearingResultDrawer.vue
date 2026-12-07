<script setup lang="ts">
import type { ButtonProps, NavigationMenuItem, TableColumn } from "@nuxt/ui";
import type { ClearingResult } from "#shared/utils/overview";

const props = defineProps<{
  result: ClearingResult | null;
  roomName: string;
  members: ReadonlyMap<string, { avatarUrl?: string | null; color?: string | null }>;
  canClearMore: boolean;
}>();
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ clearMore: [] }>();

const { t, locale } = useI18n();
const toast = useToast();
const billDate = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: "numeric",
      month: "short",
      timeZone: PHNOM_PENH_TZ,
    }),
);
const billColumns = computed<Array<TableColumn<ClearingResult["bills"][number]>>>(() => [
  {
    id: "bill",
    header: t("entries.bill"),
    cell: ({ row: { original: bill } }) =>
      entryTitle(bill.notes, bill.categoryName ?? t("common.uncategorized")),
    meta: { class: { th: "w-[29%]", td: "font-semibold text-highlighted" } },
  },
  {
    accessorKey: "date",
    header: t("entries.date"),
    cell: ({ row }) => billDate.value.format(new Date(row.original.date)),
    meta: { class: { th: "w-[17%]" } },
  },
  {
    accessorKey: "paidBy",
    header: t("common.paid_by"),
    cell: ({ row }) => row.original.paidBy || t("common.member"),
    meta: { class: { th: "w-[28%]" } },
  },
  {
    accessorKey: "amountMinor",
    header: t("common.amount"),
    cell: ({ row: { original: bill } }) =>
      formatMoney({ amount_minor: bill.amountMinor, currency: bill.currency }),
    meta: {
      class: { th: "w-[26%] text-end", td: "text-end font-semibold text-highlighted tabular-nums" },
    },
  },
]);
const clearingImages = shallowRef<Array<File>>([]);
const preparingClearingImage = ref(false);
const canShareClearingImages = ref(false);
const sharingClearingImages = ref(false);
const downloadButtonId = useId();
const downloadButton = shallowRef<HTMLElement>();
const downloadMenuOpen = ref(false);
const downloadPages = computed<Array<NavigationMenuItem>>(() =>
  clearingImages.value.map((file, index) => ({
    label: t("settlement.download_clearing_image_page", { page: index + 1 }),
    icon: "i-lucide-download",
    onSelect: () => {
      downloadMenuOpen.value = false;
      downloadBlob(file, file.name);
    },
  })),
);

async function prepare() {
  const batch = props.result;
  clearingImages.value = [];
  canShareClearingImages.value = false;
  preparingClearingImage.value = !!batch?.bills.length;
  if (!batch?.bills.length) {
    return;
  }

  try {
    const files = await createClearingImages(batch, {
      roomName: props.roomName,
      locale: locale.value,
      members: props.members,
      labels: {
        title: t("settlement.clearing_summary"),
        billsCleared: t("settlement.cleared_bills"),
        billColumns: [
          t("entries.bill"),
          t("entries.date"),
          t("common.paid_by"),
          t("common.amount"),
        ],
        member: t("common.member"),
        uncategorized: t("common.uncategorized"),
        suggestedTransfers: t("settlement.suggested_transfers"),
        noTransfers: t("common.everyone_is_even_no_transfers_needed"),
        toSettle: (amount) => t("settlement.to_settle_amount", { amount }),
      },
    });
    if (props.result !== batch) {
      return;
    }
    clearingImages.value = files;
    canShareClearingImages.value =
      typeof navigator.share === "function" && navigator.canShare?.({ files }) === true;
  } catch {
    if (props.result === batch) {
      toast.add({ title: t("settlement.could_not_create_image"), color: "error" });
    }
  } finally {
    if (props.result === batch) {
      preparingClearingImage.value = false;
    }
  }
}

async function share() {
  const files = clearingImages.value;
  if (!canShareClearingImages.value || sharingClearingImages.value || !files.length) {
    return;
  }

  sharingClearingImages.value = true;
  try {
    await navigator.share({ files });
  } catch (error) {
    if (
      clearingImages.value === files &&
      !(error instanceof DOMException && error.name === "AbortError")
    ) {
      canShareClearingImages.value = false;
    }
  } finally {
    sharingClearingImages.value = false;
  }
}

async function download() {
  const batch = props.result;
  const button = document.getElementById(downloadButtonId);
  if (!button || preparingClearingImage.value || !batch?.bills.length) {
    return;
  }
  if (!clearingImages.value.length) {
    await prepare();
    if (!open.value || props.result !== batch) {
      return;
    }
  }

  const [file] = clearingImages.value;
  if (clearingImages.value.length > 1) {
    downloadButton.value = button;
    downloadMenuOpen.value = !downloadMenuOpen.value;
  } else if (file) {
    downloadBlob(file, file.name);
  }
}

watch([open, () => props.result], ([shown, batch], [, previousBatch]) => {
  if (batch !== previousBatch) {
    clearingImages.value = [];
    canShareClearingImages.value = false;
    preparingClearingImage.value = false;
  }
  downloadMenuOpen.value = false;
  downloadButton.value = undefined;
  if (!shown || !batch) {
    return;
  }
  if (!clearingImages.value.length && !preparingClearingImage.value) {
    void prepare();
  }
});

const actions = computed<Array<ButtonProps & { id?: string }>>(() => {
  return [
    {
      icon: "i-lucide-share",
      label: t("settlement.share_clearing_image"),
      disabled: !canShareClearingImages.value,
      loading: sharingClearingImages.value,
      onClick: share,
    },
    {
      id: downloadButtonId,
      icon: "i-lucide-download",
      label: t("settlement.download_clearing_image"),
      disabled: !props.result?.bills.length,
      loading: preparingClearingImage.value,
      onClick: download,
    },
  ];
});
</script>

<template>
  <UDrawer
    v-model:open="open"
    :title="$t('settlement.suggested_transfers')"
    :description="$t('entries.transfers_for_cleared_bills')"
    handle-only
    fixed
    :ui="{
      content: 'rounded-t-2xl',
      container: 'mx-auto max-w-xl pb-[max(1rem,env(safe-area-inset-bottom))]',
    }"
  >
    <template #body>
      <div class="space-y-4">
        <section v-if="result?.bills.length" class="space-y-2">
          <h2 class="text-sm font-semibold text-toned">{{ $t("settlement.cleared_bills") }}</h2>
          <UTable
            :data="result.bills"
            :columns="billColumns"
            :get-row-id="(bill) => bill.id"
            :ui="{
              root: 'overflow-hidden rounded-xl border border-default',
              base: 'w-full table-fixed',
              thead: 'bg-elevated',
              separator: 'bg-border',
              th: 'px-2 py-2 text-xs leading-normal wrap-anywhere text-toned sm:text-sm',
              td: 'px-2 py-2.5 text-xs leading-normal wrap-anywhere whitespace-normal text-toned sm:text-sm',
            }"
          />
        </section>

        <SuggestedTransfers
          v-for="plan in result?.plans"
          :key="plan.currency"
          :currency="plan.currency"
          :transfers="plan.suggestTransfer"
          :members="members"
          :heading="plan.currency"
        />

        <div class="flex justify-center gap-2">
          <UButton
            v-for="action in actions"
            :key="action.icon"
            :id="action.id"
            color="neutral"
            variant="ghost"
            :loading="action.loading"
            :disabled="action.disabled"
            class="flex-col hover:bg-transparent active:bg-transparent"
            @click="action.onClick"
          >
            <template #leading>
              <span class="grid size-12 place-items-center rounded-full bg-elevated text-toned">
                <UIcon
                  :name="action.loading ? 'i-lucide-loader-circle' : action.icon"
                  class="size-5"
                  :class="{ 'animate-spin motion-reduce:animate-none': action.loading }"
                />
              </span>
            </template>
            <span class="wrap-anywhere">{{ action.label }}</span>
          </UButton>
        </div>

        <UPopover
          v-model:open="downloadMenuOpen"
          :reference="downloadButton"
          :portal="false"
          :content="{ side: 'top', align: 'center' }"
        >
          <template #content>
            <UNavigationMenu
              :items="downloadPages"
              orientation="vertical"
              class="max-h-48 overflow-y-auto p-1"
              :ui="{ link: 'min-h-11' }"
            />
          </template>
        </UPopover>
      </div>
    </template>

    <template #footer>
      <UButton :label="$t('common.back')" block size="lg" class="min-h-11" @click="open = false" />
    </template>
  </UDrawer>
</template>
