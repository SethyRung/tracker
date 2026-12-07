<script setup lang="ts">
import type { ApiResponse } from "#shared/types/response";
import { resolveSpinPhase } from "#shared/utils/food-pick";
import type { FoodPickDishSnapshot } from "#shared/utils/food-pick";

interface FoodPickDish {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

interface FoodPickSpin {
  id: string;
  dateKey: string;
  winningDishId: string | null;
  winningDishName: string;
  winningIndex: number;
  dishesSnapshot: Array<FoodPickDishSnapshot>;
  startedAt: string;
  durationMs: number;
}

interface FoodPickState {
  dateKey: string;
  serverTime: string;
  dishes: Array<FoodPickDish>;
  spin: FoodPickSpin | null;
  pickedDishIds: Array<string>;
}

const props = defineProps<{
  roomId: string;
  isAdmin: boolean;
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const toast = useToast();

const newDishName = ref("");
const addingDish = ref(false);
const editingDishId = ref<string | null>(null);
const editingDishName = ref("");
const savingDish = ref(false);
const deletingDishId = ref<string | null>(null);
const spinningRequest = ref(false);
const spinVisualActive = ref(false);
const settledSpinId = ref<string | null>(null);

const serverOffsetMs = ref(0);
const clockNowMs = ref(Date.now());

let eventSource: EventSource | null = null;
let phaseTimer: ReturnType<typeof setTimeout> | null = null;
let midnightTimer: ReturnType<typeof setTimeout> | null = null;

const { data, status, refresh } = useFetch<ApiResponse<FoodPickState>>(
  () => `/api/rooms/${props.roomId}/food-pick`,
  {
    server: false,
    immediate: false,
  },
);

const state = computed(() => (isSuccessResponse(data.value) ? data.value.data : undefined));
const dishes = computed(() => state.value?.dishes ?? []);
const spin = computed(() => state.value?.spin ?? null);
const pickedDishIdSet = computed(() => {
  const set = new Set(state.value?.pickedDishIds ?? []);
  if (!spinningRequest.value && uiPhase.value === "spinning" && spin.value?.winningDishId) {
    set.delete(spin.value.winningDishId);
  }
  return set;
});
const loadFailed = computed(
  () => status.value === "error" || (status.value === "success" && !state.value),
);

const spinStatus = computed(() => {
  if (!spin.value) {
    return null;
  }
  const startedAtMs = new Date(spin.value.startedAt).getTime();
  return resolveSpinPhase(startedAtMs, spin.value.durationMs, clockNowMs.value);
});

const isSpinVisuallyRunning = computed(() => {
  if (spinningRequest.value) {
    return true;
  }
  if (!spin.value) {
    return false;
  }
  if (spinVisualActive.value) {
    return true;
  }
  return spinStatus.value?.phase === "spinning" && settledSpinId.value !== spin.value.id;
});

const uiPhase = computed<"loading" | "empty" | "idle" | "spinning" | "completed">(() => {
  if (!state.value) {
    return "loading";
  }
  if (isSpinVisuallyRunning.value) {
    return "spinning";
  }
  if (dishes.value.length === 0) {
    return "empty";
  }
  if (spin.value) {
    return "completed";
  }
  return "idle";
});

const wheelPhase = computed<"idle" | "pre-spinning" | "spinning" | "completed">(() => {
  if (spinningRequest.value) {
    return "pre-spinning";
  }
  if (!spin.value) {
    return "idle";
  }
  if (isSpinVisuallyRunning.value) {
    return "spinning";
  }
  return "completed";
});

const wheelDishes = computed<Array<FoodPickDishSnapshot>>(() => {
  const result = spin.value;
  if (wheelPhase.value === "pre-spinning") {
    return dishes.value.map(({ id, name }) => ({
      id,
      name,
      disabled: pickedDishIdSet.value.has(id),
    }));
  }
  if (result && wheelPhase.value === "spinning") {
    return result.dishesSnapshot;
  }

  const snapshot = result?.dishesSnapshot;
  const disabledIds = snapshot?.some((dish) => dish.disabled !== undefined)
    ? new Set(snapshot.filter((dish) => dish.disabled).map((dish) => dish.id))
    : pickedDishIdSet.value;

  return dishes.value.map(({ id, name }) => ({
    id,
    name,
    disabled: id !== result?.winningDishId && disabledIds.has(id),
  }));
});

const wheelWinningIndex = computed(() => {
  if (wheelPhase.value === "pre-spinning") {
    return null;
  }
  const result = spin.value;
  if (!result) {
    return null;
  }
  if (wheelPhase.value === "spinning") {
    return result.winningIndex;
  }

  const index = wheelDishes.value.findIndex((dish) => dish.id === result.winningDishId);
  return index === -1 ? null : index;
});

watch(
  () => [spin.value?.id, spinStatus.value?.phase] as const,
  ([spinId, phase]) => {
    if (phase === "spinning" && spinId && settledSpinId.value !== spinId) {
      spinVisualActive.value = true;
    }
  },
  { immediate: true },
);

function handleWheelSettled() {
  spinVisualActive.value = false;
  if (!spinningRequest.value && spin.value) {
    settledSpinId.value = spin.value.id;
  }
}

function clearTimers() {
  if (phaseTimer) {
    clearTimeout(phaseTimer);
    phaseTimer = null;
  }
  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
}

function schedulePhaseTimer() {
  if (phaseTimer) {
    clearTimeout(phaseTimer);
    phaseTimer = null;
  }
  const current = spinStatus.value;
  if (!open.value || current?.phase !== "spinning") {
    return;
  }

  phaseTimer = setTimeout(() => {
    clockNowMs.value = Date.now() + serverOffsetMs.value;
  }, current.remainingMs + 40);
}

function scheduleMidnightTimer() {
  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
  if (!open.value) {
    return;
  }
  const serverNow = new Date(Date.now() + serverOffsetMs.value);
  const ms = msUntilNextPhnomPenhMidnight(serverNow);
  midnightTimer = setTimeout(() => {
    void loadState();
  }, ms + 150);
}

async function loadState() {
  await refresh();
  if (state.value?.serverTime) {
    const serverMs = new Date(state.value.serverTime).getTime();
    serverOffsetMs.value = serverMs - Date.now();
  }
  clockNowMs.value = Date.now() + serverOffsetMs.value;
  schedulePhaseTimer();
  scheduleMidnightTimer();
}

function disconnectEvents() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
}

function handleUpdate() {
  void loadState();
}

function connectEvents() {
  disconnectEvents();
  if (!open.value || !import.meta.client) {
    return;
  }

  const source = new EventSource(`/api/rooms/${props.roomId}/food-pick/events`);
  let hadError = false;

  source.addEventListener("dishes-updated", handleUpdate);
  source.addEventListener("spin-started", handleUpdate);
  source.addEventListener("open", () => {
    if (hadError) {
      hadError = false;
      void loadState();
    }
  });
  source.addEventListener("error", () => {
    hadError = true;
  });

  eventSource = source;
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible" && open.value) {
    void loadState();
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    void loadState();
    connectEvents();
    if (import.meta.client) {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
  } else {
    disconnectEvents();
    clearTimers();
    editingDishId.value = null;
    spinningRequest.value = false;
    spinVisualActive.value = false;
    settledSpinId.value = null;
    if (import.meta.client) {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  }
});

onBeforeUnmount(() => {
  disconnectEvents();
  clearTimers();
  if (import.meta.client) {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }
});

async function addDish() {
  const name = newDishName.value.trim();
  if (!name || addingDish.value) {
    return;
  }
  addingDish.value = true;
  try {
    const res = await $fetch<ApiResponse<FoodPickDish>>(
      `/api/rooms/${props.roomId}/food-pick/dishes`,
      {
        method: "POST",
        body: { name },
      },
    );
    if (isSuccessResponse(res)) {
      newDishName.value = "";
      await loadState();
    } else {
      toast.add({
        color: "error",
        title: res.status.message || t("common.could_not_save"),
      });
    }
  } catch (error) {
    toast.add({
      color: "error",
      title: getErrorMessage(error, t("common.could_not_save")),
    });
  } finally {
    addingDish.value = false;
  }
}

function startEditing(dish: FoodPickDish) {
  editingDishId.value = dish.id;
  editingDishName.value = dish.name;
}

function cancelEditing() {
  editingDishId.value = null;
  editingDishName.value = "";
}

async function saveEdit(dishId: string) {
  const name = editingDishName.value.trim();
  if (!name || savingDish.value) {
    return;
  }
  savingDish.value = true;
  try {
    const res = await $fetch<ApiResponse<FoodPickDish>>(
      `/api/rooms/${props.roomId}/food-pick/dishes/${dishId}`,
      {
        method: "PATCH",
        body: { name },
      },
    );
    if (isSuccessResponse(res)) {
      cancelEditing();
      await loadState();
    } else {
      toast.add({
        color: "error",
        title: res.status.message || t("common.could_not_save"),
      });
    }
  } catch (error) {
    toast.add({
      color: "error",
      title: getErrorMessage(error, t("common.could_not_save")),
    });
  } finally {
    savingDish.value = false;
  }
}

async function removeDish(dishId: string) {
  if (deletingDishId.value) {
    return;
  }
  deletingDishId.value = dishId;
  try {
    const res = await $fetch<ApiResponse<{ id: string }>>(
      `/api/rooms/${props.roomId}/food-pick/dishes/${dishId}`,
      {
        method: "DELETE",
      },
    );
    if (isSuccessResponse(res)) {
      if (editingDishId.value === dishId) {
        cancelEditing();
      }
      await loadState();
    } else {
      toast.add({
        color: "error",
        title: res.status.message || t("common.could_not_remove"),
      });
    }
  } catch (error) {
    toast.add({
      color: "error",
      title: getErrorMessage(error, t("common.could_not_remove")),
    });
  } finally {
    deletingDishId.value = null;
  }
}

async function spinWheel() {
  if (spinningRequest.value || !props.isAdmin) {
    return;
  }
  spinningRequest.value = true;
  spinVisualActive.value = true;
  settledSpinId.value = null;
  try {
    const res = await $fetch<
      ApiResponse<{ dateKey: string; serverTime: string; spin: FoodPickSpin | null }>
    >(`/api/rooms/${props.roomId}/food-pick/spin`, {
      method: "POST",
    });
    if (isSuccessResponse(res)) {
      if (res.data.serverTime) {
        const serverMs = new Date(res.data.serverTime).getTime();
        serverOffsetMs.value = serverMs - Date.now();
      }
      clockNowMs.value = Date.now() + serverOffsetMs.value;
      if (data.value && isSuccessResponse(data.value) && res.data.spin) {
        data.value = {
          ...data.value,
          data: {
            ...data.value.data,
            dateKey: res.data.dateKey,
            serverTime: res.data.serverTime,
            spin: res.data.spin,
          },
        };
      }
      schedulePhaseTimer();
      void loadState();
    } else {
      if (wheelDishes.value.length === 0) {
        spinVisualActive.value = false;
      }
      toast.add({ color: "error", title: res.status.message || t("food_pick.could_not_spin") });
    }
  } catch (error) {
    if (wheelDishes.value.length === 0) {
      spinVisualActive.value = false;
    }
    toast.add({
      color: "error",
      title: getErrorMessage(error, t("food_pick.could_not_spin")),
    });
  } finally {
    spinningRequest.value = false;
  }
}
</script>

<template>
  <ClientOnly>
    <UDrawer
      v-model:open="open"
      :title="$t('common.food_picker')"
      :description="$t('food_pick.subtitle')"
      handle-only
      fixed
      :ui="{
        content: 'rounded-t-2xl max-h-[92dvh]',
        container: 'mx-auto max-w-xl overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]',
        title: 'text-2xl leading-snug font-bold [&:lang(en)]:tracking-tight',
        description: 'mt-1 text-sm leading-relaxed text-pretty',
      }"
    >
      <template #body>
        <div class="space-y-6">
          <div
            v-if="loadFailed"
            class="rounded-xl border border-default bg-muted px-4 py-6 text-center"
          >
            <p class="text-sm font-medium text-highlighted">{{ $t("common.could_not_load") }}</p>
            <UButton
              :label="$t('common.try_again')"
              color="neutral"
              variant="soft"
              size="sm"
              class="mt-3 min-h-11"
              @click="loadState()"
            />
          </div>

          <div v-else-if="uiPhase === 'loading'" class="space-y-4 py-4">
            <USkeleton class="mx-auto size-64 rounded-full" />
            <USkeleton class="mx-auto h-11 w-48 rounded-lg" />
          </div>

          <div
            v-else-if="uiPhase === 'empty'"
            class="flex flex-col items-center gap-3 rounded-2xl border border-default bg-muted/50 px-5 py-8 text-center"
          >
            <div class="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
              <UIcon name="i-lucide-utensils" class="size-6" />
            </div>
            <div class="space-y-1">
              <p class="text-base font-semibold text-highlighted">
                {{ $t("food_pick.empty_title") }}
              </p>
              <p class="text-sm text-muted">
                {{ $t(isAdmin ? "food_pick.empty_admin_hint" : "food_pick.empty_member_hint") }}
              </p>
            </div>
          </div>

          <div v-else class="space-y-5">
            <FoodPickWheel
              v-if="wheelDishes.length"
              :dishes="wheelDishes"
              :spin-id="spin?.id ?? null"
              :winning-index="wheelWinningIndex"
              :phase="wheelPhase"
              :remaining-ms="spinStatus?.remainingMs ?? 0"
              @settled="handleWheelSettled"
            />

            <div v-if="uiPhase === 'idle'" class="space-y-2 text-center">
              <UButton
                v-if="isAdmin"
                icon="i-lucide-dices"
                :label="$t('food_pick.spin_for_today')"
                size="lg"
                block
                :loading="spinningRequest"
                class="min-h-11"
                @click="spinWheel"
              />
              <p
                v-else
                class="rounded-xl border border-default bg-muted px-4 py-3 text-sm text-toned"
              >
                {{ $t("food_pick.waiting_for_admin") }}
              </p>
            </div>

            <div
              v-else-if="uiPhase === 'spinning'"
              class="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-center"
            >
              <p class="text-sm font-semibold text-primary">{{ $t("food_pick.spinning_now") }}</p>
              <p class="text-xs text-muted">{{ $t("food_pick.everyone_sees_same_spin") }}</p>
            </div>

            <div v-else-if="uiPhase === 'completed' && spin" class="space-y-3">
              <div
                class="flex items-center gap-3.5 rounded-2xl border border-primary/20 bg-primary-50/70 px-4 py-3.5"
              >
                <div
                  class="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-inverted shadow-xs"
                >
                  <UIcon name="i-lucide-utensils" class="size-5" />
                </div>

                <div class="min-w-0 flex-1">
                  <p class="text-[11px] font-semibold tracking-wider text-primary uppercase">
                    {{ $t("food_pick.todays_pick") }}
                  </p>
                  <p
                    class="font-serif text-xl leading-snug font-bold wrap-anywhere text-highlighted"
                  >
                    {{ spin.winningDishName }}
                  </p>
                </div>
              </div>

              <UButton
                v-if="isAdmin && dishes.length > 0"
                icon="i-lucide-dices"
                :label="$t('food_pick.spin_for_today')"
                size="lg"
                block
                :loading="spinningRequest"
                class="min-h-11"
                @click="spinWheel"
              />
            </div>
          </div>

          <section class="space-y-3 border-t border-default pt-4">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ $t("food_pick.dishes_list") }}
                </h3>
                <UBadge
                  v-if="pickedDishIdSet.size > 0"
                  :label="`${pickedDishIdSet.size} / ${dishes.length} ${$t('food_pick.picked')}`"
                  color="neutral"
                  variant="subtle"
                  size="xs"
                  class="rounded-full"
                />
              </div>
              <span class="text-xs text-muted tabular-nums">
                {{ $t("food_pick.dish_count", { count: dishes.length }) }}
              </span>
            </div>

            <form v-if="isAdmin" class="flex gap-2" @submit.prevent="addDish">
              <UInput
                v-model="newDishName"
                :placeholder="$t('food_pick.add_dish_placeholder')"
                maxlength="60"
                size="lg"
                class="min-w-0 flex-1"
                :ui="{ base: 'min-h-11' }"
              />
              <UButton
                type="submit"
                icon="i-lucide-plus"
                :label="$t('common.add')"
                size="lg"
                :loading="addingDish"
                :disabled="!newDishName.trim()"
                class="min-h-11 shrink-0"
              />
            </form>

            <ul
              v-if="dishes.length > 0"
              class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
            >
              <li
                v-for="dish in dishes"
                :key="dish.id"
                class="flex min-h-12 items-center gap-2 px-3 py-2"
              >
                <template v-if="editingDishId === dish.id">
                  <form
                    class="flex min-w-0 flex-1 items-center gap-2"
                    @submit.prevent="saveEdit(dish.id)"
                  >
                    <UInput
                      v-model="editingDishName"
                      maxlength="60"
                      size="md"
                      class="min-w-0 flex-1"
                      :ui="{ base: 'min-h-10' }"
                    />
                    <UButton
                      type="submit"
                      icon="i-lucide-check"
                      size="sm"
                      color="primary"
                      :loading="savingDish"
                      :disabled="!editingDishName.trim()"
                      class="size-10 justify-center"
                    />
                    <UButton
                      icon="i-lucide-x"
                      size="sm"
                      color="neutral"
                      variant="ghost"
                      class="size-10 justify-center"
                      @click="cancelEditing"
                    />
                  </form>
                </template>

                <template v-else>
                  <span
                    class="min-w-0 flex-1 text-sm font-medium wrap-anywhere"
                    :class="
                      pickedDishIdSet.has(dish.id) ? 'text-muted line-through' : 'text-highlighted'
                    "
                  >
                    {{ dish.name }}
                  </span>

                  <UBadge
                    v-if="pickedDishIdSet.has(dish.id)"
                    :label="$t('food_pick.picked')"
                    color="neutral"
                    variant="subtle"
                    size="xs"
                    class="shrink-0 rounded-full"
                  />

                  <div v-if="isAdmin" class="flex shrink-0 items-center gap-1">
                    <UButton
                      icon="i-lucide-pencil"
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      square
                      class="size-10 justify-center text-toned"
                      @click="startEditing(dish)"
                    />
                    <UButton
                      icon="i-lucide-trash-2"
                      color="error"
                      variant="ghost"
                      size="sm"
                      square
                      :loading="deletingDishId === dish.id"
                      class="size-10 justify-center"
                      @click="removeDish(dish.id)"
                    />
                  </div>
                </template>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </UDrawer>
  </ClientOnly>
</template>
