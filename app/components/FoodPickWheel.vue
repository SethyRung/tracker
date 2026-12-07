<script setup lang="ts">
import {
  FOOD_PICK_ACCEL_MS,
  FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
  FOOD_PICK_DECEL_POWER,
  FOOD_PICK_SLICE_MARGIN,
  computeDecelerationPlan,
  computeWheelTargetAngle,
} from "#shared/utils/food-pick";
import type { FoodPickDishSnapshot } from "#shared/utils/food-pick";

const props = withDefaults(
  defineProps<{
    dishes: Array<FoodPickDishSnapshot>;
    spinId?: string | null;
    winningIndex?: number | null;
    phase: "idle" | "pre-spinning" | "spinning" | "completed";
    remainingMs?: number;
  }>(),
  {
    spinId: null,
    winningIndex: null,
    remainingMs: 0,
  },
);

const emit = defineEmits<{
  settled: [];
}>();

const WHEEL_RADIUS = 400;
const SLICE_PAINTS = [
  "silver",
  "white",
  "blush",
  "silver",
  "blush",
  "white",
  "silver",
  "white",
  "blush",
  "silver",
  "blush",
  "silver",
] as const;
const wheelId = useId();
const BEZEL_DOTS = Array.from({ length: 12 }, (_, index) => {
  return polarToCartesian(index * 30, 429);
});

type WheelMode =
  | "idle"
  | "pre-spinning"
  | "accelerating-to-target"
  | "decelerating"
  | "coasting-stop"
  | "settled";

interface PendingTarget {
  spinKey: string;
  winningIndex: number;
  dishCount: number;
  remainingMs: number;
}

const ACCEL_DEG_PER_MS2 = FOOD_PICK_CRUISE_SPEED_DEG_PER_MS / FOOD_PICK_ACCEL_MS;

const rotationDeg = ref(0);
let mode: WheelMode = "idle";
let velocityDegPerMs = 0;
let rafId: number | null = null;
let lastTickMs = 0;
let activeSpinKey: string | null = null;
let settledSpinKey: string | null = null;
let pendingTarget: PendingTarget | null = null;
let decelStartAngle = 0;
let decelTargetAngle = 0;
let decelDurationMs = 0;
let decelStartTimeMs = 0;

function stopLoop() {
  if (rafId !== null && typeof cancelAnimationFrame !== "undefined") {
    cancelAnimationFrame(rafId);
  }
  rafId = null;
  lastTickMs = 0;
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function randomSlicePosition(): number {
  return FOOD_PICK_SLICE_MARGIN + Math.random() * (1 - 2 * FOOD_PICK_SLICE_MARGIN);
}

function wheelUrl(name: string) {
  return `url(#${wheelId}-${name})`;
}

function polarToCartesian(degFromTop: number, radius: number) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: radius * Math.cos(rad),
    y: radius * Math.sin(rad),
  };
}

function slicePath(index: number, total: number) {
  const sliceAngle = 360 / total;
  const startDeg = index * sliceAngle;
  const endDeg = (index + 1) * sliceAngle;
  const start = polarToCartesian(startDeg, WHEEL_RADIUS);
  const end = polarToCartesian(endDeg, WHEEL_RADIUS);
  const largeArcFlag = sliceAngle > 180 ? 1 : 0;
  return `M 0 0 L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

const labelSize = computed(() => Math.min(32, 384 / Math.max(1, props.dishes.length)));

const slices = computed(() => {
  const total = props.dishes.length;
  const winner =
    props.phase === "idle" || props.phase === "pre-spinning" ? null : props.winningIndex;

  return props.dishes.map((dish, index) => {
    const midAngle = total === 1 && winner === null ? 0 : ((index + 0.5) * 360) / total;
    const relativeIndex = (index - (winner ?? 0) + total) % total;
    const landsOnLeft = (winner === null ? index + 0.5 : relativeIndex) >= total / 2;
    const labelAngle = total === 1 ? 90 : landsOnLeft ? 180 : 0;
    const paint = SLICE_PAINTS[index % SLICE_PAINTS.length] ?? "white";
    const isWinner = index === winner;
    const selected = props.phase === "completed" && isWinner;
    const labelRadius = isWinner ? 237 : 273;
    const face = selected ? "red" : dish.disabled ? "disabled" : paint;

    return {
      ...dish,
      path: total > 1 ? slicePath(index, total) : "",
      transform: `rotate(${midAngle - 90}) translate(${labelRadius} 0) rotate(${labelAngle})`,
      fill: face === "white" ? "white" : wheelUrl(face),
      labelWidth: isWinner ? 232 : 254,
      fontSize: isWinner ? labelSize.value * 0.9 : labelSize.value,
      selected,
    };
  });
});

function beginDeceleration(nowMs: number) {
  if (!pendingTarget) {
    return;
  }
  const plan = computeDecelerationPlan({
    currentAngle: rotationDeg.value,
    velocityDegPerMs: velocityDegPerMs || FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
    dishCount: pendingTarget.dishCount,
    winningIndex: pendingTarget.winningIndex,
    remainingMs: pendingTarget.remainingMs,
    slicePosition: randomSlicePosition(),
  });
  decelStartAngle = plan.startAngle;
  decelTargetAngle = plan.targetAngle;
  decelDurationMs = plan.durationMs;
  decelStartTimeMs = nowMs;
  mode = "decelerating";
}

function beginCoastStop(nowMs: number) {
  const speed = Math.max(0.05, velocityDegPerMs);
  const durationMs = 900;
  const delta = (speed * durationMs) / FOOD_PICK_DECEL_POWER;
  decelStartAngle = rotationDeg.value;
  decelTargetAngle = decelStartAngle + Math.max(15, delta);
  decelDurationMs = (FOOD_PICK_DECEL_POWER * (decelTargetAngle - decelStartAngle)) / speed;
  decelStartTimeMs = nowMs;
  mode = "coasting-stop";
}

function tick(nowMs: number) {
  rafId = null;
  const dt = lastTickMs > 0 ? Math.min(50, Math.max(0, nowMs - lastTickMs)) : 16;
  lastTickMs = nowMs;

  if (mode === "pre-spinning") {
    velocityDegPerMs = Math.min(
      FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
      velocityDegPerMs + ACCEL_DEG_PER_MS2 * dt,
    );
    rotationDeg.value += velocityDegPerMs * dt;
    ensureLoopRunning();
    return;
  }

  if (mode === "accelerating-to-target") {
    velocityDegPerMs = Math.min(
      FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
      velocityDegPerMs + ACCEL_DEG_PER_MS2 * dt,
    );
    rotationDeg.value += velocityDegPerMs * dt;
    if (velocityDegPerMs >= FOOD_PICK_CRUISE_SPEED_DEG_PER_MS) {
      beginDeceleration(nowMs);
    }
    ensureLoopRunning();
    return;
  }

  if (mode === "decelerating" || mode === "coasting-stop") {
    const elapsed = Math.max(0, nowMs - decelStartTimeMs);
    const u = Math.min(1, elapsed / Math.max(1, decelDurationMs));
    const eased = 1 - (1 - u) ** FOOD_PICK_DECEL_POWER;
    rotationDeg.value = decelStartAngle + (decelTargetAngle - decelStartAngle) * eased;
    const decelInitialSpeed =
      (FOOD_PICK_DECEL_POWER * (decelTargetAngle - decelStartAngle)) / Math.max(1, decelDurationMs);
    velocityDegPerMs = decelInitialSpeed * (1 - u) ** (FOOD_PICK_DECEL_POWER - 1);

    if (u >= 1) {
      rotationDeg.value = normalizeDeg(decelTargetAngle);
      velocityDegPerMs = 0;
      const wasTargetSpin = mode === "decelerating";
      settledSpinKey = wasTargetSpin ? activeSpinKey : null;
      pendingTarget = null;
      mode = wasTargetSpin ? "settled" : "idle";
      lastTickMs = 0;
      emit("settled");
      return;
    }
    ensureLoopRunning();
  }
}

function ensureLoopRunning() {
  if (rafId !== null || typeof requestAnimationFrame === "undefined") {
    return;
  }
  rafId = requestAnimationFrame(tick);
}

function syncRotation() {
  const total = props.dishes.length;
  if (total === 0) {
    stopLoop();
    mode = "idle";
    velocityDegPerMs = 0;
    rotationDeg.value = 0;
    activeSpinKey = null;
    settledSpinKey = null;
    pendingTarget = null;
    return;
  }

  const spinKey =
    props.winningIndex !== null ? `${props.spinId ?? "spin"}:${props.winningIndex}:${total}` : null;

  if (props.phase === "pre-spinning") {
    settledSpinKey = null;
    pendingTarget = null;
    activeSpinKey = null;
    if (mode !== "pre-spinning") {
      mode = "pre-spinning";
      ensureLoopRunning();
    }
    return;
  }

  if (props.phase === "spinning" && props.winningIndex !== null && spinKey) {
    if (
      activeSpinKey === spinKey &&
      (mode === "accelerating-to-target" || mode === "decelerating")
    ) {
      return;
    }
    if (settledSpinKey === spinKey && mode === "settled") {
      return;
    }

    pendingTarget = {
      spinKey,
      winningIndex: props.winningIndex,
      dishCount: total,
      remainingMs: props.remainingMs,
    };
    activeSpinKey = spinKey;
    settledSpinKey = null;

    if (typeof requestAnimationFrame === "undefined") {
      rotationDeg.value = computeWheelTargetAngle(total, props.winningIndex, 6, 0.5);
      mode = "settled";
      settledSpinKey = spinKey;
      return;
    }

    if (velocityDegPerMs >= FOOD_PICK_CRUISE_SPEED_DEG_PER_MS) {
      beginDeceleration(performance.now());
    } else {
      mode = "accelerating-to-target";
    }
    ensureLoopRunning();
    return;
  }

  if (props.phase === "completed" && props.winningIndex !== null && spinKey) {
    if (settledSpinKey === spinKey && mode === "settled") {
      return;
    }

    if (
      activeSpinKey === spinKey &&
      (mode === "accelerating-to-target" || mode === "decelerating")
    ) {
      return;
    }

    if (
      (mode === "pre-spinning" || mode === "accelerating-to-target" || mode === "decelerating") &&
      typeof requestAnimationFrame !== "undefined"
    ) {
      pendingTarget = {
        spinKey,
        winningIndex: props.winningIndex,
        dishCount: total,
        remainingMs: 0,
      };
      activeSpinKey = spinKey;
      settledSpinKey = null;
      if (velocityDegPerMs >= FOOD_PICK_CRUISE_SPEED_DEG_PER_MS) {
        beginDeceleration(performance.now());
      } else {
        mode = "accelerating-to-target";
      }
      ensureLoopRunning();
      return;
    }

    stopLoop();
    velocityDegPerMs = 0;
    pendingTarget = null;
    activeSpinKey = spinKey;
    settledSpinKey = spinKey;
    mode = "settled";
    rotationDeg.value = normalizeDeg(computeWheelTargetAngle(total, props.winningIndex, 0, 0.5));
    return;
  }

  if (
    (mode === "pre-spinning" || velocityDegPerMs > 0.02) &&
    typeof requestAnimationFrame !== "undefined"
  ) {
    pendingTarget = null;
    activeSpinKey = null;
    settledSpinKey = null;
    beginCoastStop(performance.now());
    ensureLoopRunning();
    return;
  }

  stopLoop();
  velocityDegPerMs = 0;
  mode = "idle";
  rotationDeg.value = 0;
  activeSpinKey = null;
  settledSpinKey = null;
  pendingTarget = null;
}

watch(
  () => [props.phase, props.spinId, props.winningIndex, props.dishes.length] as const,
  () => {
    syncRotation();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  stopLoop();
});
</script>

<template>
  <svg viewBox="-512 -512 1024 1024" class="mx-auto block h-auto w-full max-w-sm select-none">
    <defs>
      <linearGradient :id="`${wheelId}-rim`" x2="0%" y2="100%">
        <stop stop-color="#f8f9f9" />
        <stop offset="1" stop-color="#eef0f0" />
      </linearGradient>
      <linearGradient :id="`${wheelId}-silver`" x2="0%" y2="100%">
        <stop stop-color="#f0f0f1" />
        <stop offset="1" stop-color="#f8f8f8" />
      </linearGradient>
      <linearGradient :id="`${wheelId}-blush`" x2="0%" y2="100%">
        <stop stop-color="#fcebe8" />
        <stop offset="1" stop-color="#fff5f2" />
      </linearGradient>
      <linearGradient :id="`${wheelId}-red`" x2="100%" y2="100%">
        <stop stop-color="#963229" />
        <stop offset="1" stop-color="#b44a3c" />
      </linearGradient>
      <linearGradient :id="`${wheelId}-hub`" x2="0%" y2="100%">
        <stop stop-color="#fff" />
        <stop offset="0.7" stop-color="#f5f6f6" />
        <stop offset="1" stop-color="#d9dcdd" />
      </linearGradient>
      <pattern
        :id="`${wheelId}-disabled`"
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="14" height="14" fill="#dee0e2" />
        <rect width="2" height="14" fill="#bec2c6" />
      </pattern>
      <filter :id="`${wheelId}-rim-shadow`" x="-10%" y="-10%" width="120%" height="125%">
        <feDropShadow dy="21" stdDeviation="18" flood-color="#202124" flood-opacity="0.24" />
      </filter>
      <filter :id="`${wheelId}-detail-shadow`" x="-35%" y="-30%" width="170%" height="180%">
        <feDropShadow dy="12" stdDeviation="10" flood-color="#202124" flood-opacity="0.26" />
      </filter>
    </defs>

    <circle
      r="445"
      :fill="wheelUrl('rim')"
      stroke="#c6c8ca"
      stroke-width="3"
      :filter="wheelUrl('rim-shadow')"
    />
    <circle r="414" fill="none" stroke="#c9cbcc" stroke-width="2.5" />

    <circle
      v-for="(dot, index) in BEZEL_DOTS"
      :key="index"
      :cx="dot.x"
      :cy="dot.y"
      r="5.5"
      fill="#a54034"
    />

    <circle :r="WHEEL_RADIUS" fill="white" />
    <g :style="{ transform: `rotate(${rotationDeg}deg)` }">
      <g v-for="slice in slices" :key="slice.id">
        <path
          v-if="slice.path"
          :d="slice.path"
          :fill="slice.fill"
          stroke="#c9cbcc"
          stroke-width="3"
          stroke-linejoin="round"
        />
        <circle v-else :r="WHEEL_RADIUS" :fill="slice.fill" />

        <g :transform="slice.transform">
          <foreignObject :x="-slice.labelWidth / 2" y="-25" :width="slice.labelWidth" height="50">
            <div class="flex h-full items-center justify-center">
              <span
                class="truncate leading-none"
                :class="
                  slice.selected
                    ? 'font-semibold text-inverted'
                    : slice.disabled
                      ? 'font-medium text-toned line-through'
                      : 'font-medium text-highlighted'
                "
                :style="{ fontSize: `${slice.fontSize}px` }"
              >
                {{ slice.name }}
              </span>
            </div>
          </foreignObject>
        </g>
      </g>
    </g>
    <circle :r="WHEEL_RADIUS" fill="none" stroke="#c6c8ca" stroke-width="3" />

    <g :filter="wheelUrl('detail-shadow')">
      <circle r="107" :fill="wheelUrl('hub')" />
      <circle r="91" :fill="wheelUrl('rim')" stroke="#bfc2c4" stroke-width="2.5" />
      <path
        d="M-30 -40v20a11 11 0 0 0 22 0v-20 M-19 -40v31 M-19 -10v48"
        fill="none"
        stroke="#a53d32"
        stroke-linecap="round"
        stroke-width="8.5"
      />
      <ellipse cx="19" cy="-23" rx="14" ry="20" fill="#a53d32" />
      <path d="M19 -12v50" stroke="#a53d32" stroke-linecap="round" stroke-width="10" />
    </g>

    <g transform="translate(0 -421)" :filter="wheelUrl('detail-shadow')">
      <path
        d="M0 66 C-8 66 -32 34 -40 20.6 A45 45 0 1 1 40 20.6 C32 34 8 66 0 66 Z"
        :fill="wheelUrl('red')"
      />
      <circle r="27" fill="none" stroke="#fffaf7" stroke-width="6" />
    </g>
  </svg>
</template>
