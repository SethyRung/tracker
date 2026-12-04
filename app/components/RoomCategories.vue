<script setup lang="ts">
import { CURRENCIES, type Currency } from "#shared/types/money";
import type CategoryForm from "./CategoryForm.vue";

interface Entry {
  id: string;
  categoryId: string | null;
  templateId: string | null;
  currency: Currency;
  amountMinor: number;
  date: string;
  status: "draft" | "published";
}

const props = defineProps<{
  roomId: string;
  monthLabel: string;
  entries?: Entry[];
  members?: InstanceType<typeof CategoryForm>["$props"]["members"];
  isAdmin: boolean;
}>();
const emit = defineEmits<{ refresh: [] }>();
const open = defineModel<boolean>("open", { default: false });
const editCategoryId = defineModel<string | null>("editCategoryId", { default: null });
const { t, locale } = useI18n();
const toast = useToast();

const { data, status, refresh } = useLazyFetch(() => `/api/rooms/${props.roomId}/categories`, {
  server: false,
  immediate: false,
});
const categories = computed(() => (isSuccessResponse(data.value) ? data.value.data : undefined));
type Category = NonNullable<typeof categories.value>[number];

const editing = shallowRef<Category | null>(null);
const formOpen = ref(false);
const removeOpen = ref(false);
const search = ref("");
const filter = ref<Category["recurringType"] | "all">("all");
const filters = computed(
  () =>
    [
      { value: "all", label: t("categories.all") },
      { value: "recurring", label: t("common.recurring") },
      { value: "once", label: t("categories.once_mo") },
      { value: "unlimited", label: t("categories.unlimited") },
    ] as const,
);
const ruleLabels = computed(() => ({
  recurring: t("common.recurring"),
  once: t("categories.once_a_month"),
  unlimited: t("categories.unlimited"),
}));
const activeSearch = computed(() => search.value.trim().toLocaleLowerCase(locale.value));

const visibleCategories = computed(() =>
  (categories.value ?? [])
    .filter(
      (category) =>
        (filter.value === "all" || category.recurringType === filter.value) &&
        category.name.toLocaleLowerCase(locale.value).includes(activeSearch.value),
    )
    .map((category) => {
      const bills = props.entries?.filter(
        (entry) => entry.categoryId === category.id && entry.status === "published",
      );
      const totals = CURRENCIES.flatMap((currency) => {
        const entries = bills?.filter((entry) => entry.currency === currency);
        return entries?.length
          ? [
              formatMoney({
                currency,
                amount_minor: entries.reduce((sum, entry) => sum + entry.amountMinor, 0),
              }),
            ]
          : [];
      });
      const recurring = category.recurringType === "recurring";
      const posted =
        recurring &&
        bills?.find(
          (entry) =>
            entry.id === category.currentEntryId || entry.templateId === category.template?.id,
        );
      const summary = posted
        ? t("categories.posted_on", {
            date: toDayJS(posted.date).tz(PHNOM_PENH_TZ).locale(locale.value).format("MMM D"),
          })
        : recurring && category.template?.isActive === false
          ? t("categories.paused")
          : bills &&
            (bills.length ? t("categories.bill_count", bills.length) : t("categories.no_bills"));

      return { category, totals, summary };
    }),
);

watch(
  open,
  (shown) => {
    if (shown) {
      void refresh();
      return;
    }
    editCategoryId.value = null;
    formOpen.value = false;
    removeOpen.value = false;
  },
  { immediate: true },
);

watch([open, categories, editCategoryId], ([shown, list, id]) => {
  if (!shown || !id || !list) return;
  const match = list.find((category) => category.id === id);
  editCategoryId.value = null;
  if (match) showForm(match);
});

function showForm(category: Category | null = null) {
  editing.value = category;
  formOpen.value = true;
}

function refreshRoom() {
  void refresh();
  emit("refresh");
}

async function removeCategory(close: () => void) {
  const category = editing.value;
  if (!props.isAdmin || !category) return;

  try {
    const response = await $fetch(`/api/rooms/${props.roomId}/categories/${category.id}`, {
      method: "DELETE",
    });
    if (!isSuccessResponse(response)) throw new Error(response.status.message);
    close();
    formOpen.value = false;
    refreshRoom();
    toast.add({ title: t("categories.category_removed"), color: "success" });
  } catch (error) {
    toast.add({
      title: t("categories.could_not_remove_category"),
      description: getErrorMessage(error, t("common.try_again")),
      color: "error",
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="$t('common.categories')"
    fullscreen
    closeIcon="i-lucide-chevron-left"
    :ui="fullscreenModalUi"
  >
    <slot></slot>

    <template #body>
      <div class="mx-auto w-full max-w-xl space-y-4">
        <UInput
          v-model="search"
          type="search"
          :placeholder="$t('categories.search_categories')"
          icon="i-lucide-search"
          color="neutral"
          size="lg"
          class="w-full"
          :ui="{ base: 'min-h-11' }"
        />

        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="item in filters"
            :key="item.value"
            :label="item.label"
            :color="filter === item.value ? 'primary' : 'neutral'"
            :variant="filter === item.value ? 'soft' : 'outline'"
            class="min-h-10 rounded-full px-3"
            @click="filter = item.value"
          />
        </div>

        <h2 class="pt-1 text-sm font-semibold text-toned">{{ monthLabel }}</h2>

        <UAlert
          v-if="status === 'error' || (status === 'success' && !categories)"
          :title="$t('categories.could_not_load_categories')"
          color="error"
          variant="subtle"
          :actions="[
            {
              label: $t('common.try_again'),
              color: 'error',
              variant: 'outline',
              onClick: () => refresh(),
            },
          ]"
        />

        <ul
          v-else-if="!categories"
          class="divide-y divide-default rounded-xl border border-default"
        >
          <li v-for="index in 4" :key="index" class="flex min-h-16 items-center gap-3 px-3 py-2">
            <USkeleton class="size-10 shrink-0 rounded-lg motion-reduce:animate-none" />
            <div class="flex-1 space-y-2">
              <USkeleton class="h-4 w-24 motion-reduce:animate-none" />
              <USkeleton class="h-3 w-16 motion-reduce:animate-none" />
            </div>
            <USkeleton class="h-4 w-16 motion-reduce:animate-none" />
          </li>
        </ul>

        <ul
          v-else-if="visibleCategories.length"
          class="divide-y divide-default overflow-hidden rounded-xl border border-default"
        >
          <li v-for="{ category, totals, summary } in visibleCategories" :key="category.id">
            <button
              type="button"
              class="flex min-h-16 w-full items-center gap-2 px-3 py-2 text-start hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-3"
              @click="showForm(category)"
            >
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-elevated text-toned"
              >
                <UIcon :name="categoryIcon(category.name)" class="size-5" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-semibold wrap-anywhere text-highlighted">{{
                  category.name
                }}</span>
                <span class="block text-xs text-muted">{{
                  ruleLabels[category.recurringType]
                }}</span>
              </span>
              <span class="max-w-2/5 min-w-0 text-end tabular-nums">
                <span
                  v-for="(total, index) in totals"
                  :key="total"
                  class="block wrap-anywhere"
                  :class="
                    index === 0 ? 'text-sm font-semibold text-highlighted' : 'text-xs text-muted'
                  "
                  >{{ total }}</span
                >
                <span v-if="summary && totals.length < 2" class="block text-xs text-muted">{{
                  summary
                }}</span>
              </span>
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-muted" />
            </button>
          </li>
        </ul>

        <p v-else class="rounded-xl border border-default px-4 py-8 text-center text-sm text-muted">
          {{
            $t(
              activeSearch || filter !== "all"
                ? "categories.no_matching_categories"
                : "categories.no_categories",
            )
          }}
        </p>
      </div>

      <CategoryForm
        v-model:open="formOpen"
        :room-id="roomId"
        :members="members ?? []"
        :category="editing"
        :readonly="!isAdmin"
        fullscreen
        @refresh="refreshRoom"
        @remove="removeOpen = true"
      />

      <RemoveModal
        v-model:open="removeOpen"
        :title="$t('categories.remove_category', { name: editing?.name })"
        :description="
          $t('categories.existing_entries_keep_their_label_but_new_entries_can_t_use_this_categ')
        "
        :on-delete="removeCategory"
      />
    </template>

    <template v-if="isAdmin" #footer>
      <UButton
        icon="i-lucide-plus"
        :label="$t('categories.new_category')"
        size="lg"
        block
        class="mx-auto min-h-13 max-w-xl"
        @click="showForm()"
      />
    </template>
  </UModal>
</template>
