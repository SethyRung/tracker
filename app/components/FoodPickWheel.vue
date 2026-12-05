<script setup lang="ts">
import {
  FOOD_PICK_SPIN_DURATION_MS,
  computeWheelTargetAngle,
  type FoodPickDishSnapshot,
} from "#shared/utils/food-pick";

const props = withDefaults(
  defineProps<{
    dishes: FoodPickDishSnapshot[];
    winningIndex?: number | null;
    phase: "idle" | "spinning" | "completed";
    remainingMs?: number;
  }>(),
  {
    winningIndex: null,
    remainingMs: 0,
  },
);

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

const rotationDeg = ref(0);
const transitionDurationMs = ref(0);
let rafIds: number[] = [];

function clearPendingFrames() {
  for (const id of rafIds) {
    cancelAnimationFrame(id);
  }
  rafIds = [];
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
  const winner = props.phase === "idle" ? null : props.winningIndex;

  return props.dishes.map((dish, index) => {
    const midAngle = total === 1 && winner === null ? 0 : ((index + 0.5) * 360) / total;
    const relativeIndex = (index - (winner ?? 0) + total) % total;
    const landsOnLeft = (winner === null ? index + 0.5 : relativeIndex) >= total / 2;
    const labelAngle = total === 1 ? 90 : landsOnLeft ? 180 : 0;
    const paint = SLICE_PAINTS[relativeIndex % SLICE_PAINTS.length] ?? "white";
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

function syncRotation() {
  clearPendingFrames();
  const total = props.dishes.length;
  if (total === 0) {
    transitionDurationMs.value = 0;
    rotationDeg.value = 0;
    return;
  }

  if (props.phase === "idle" || props.winningIndex === null) {
    transitionDurationMs.value = 0;
    rotationDeg.value = 0;
    return;
  }

  const targetAngle = computeWheelTargetAngle(total, props.winningIndex, 6);

  if (props.phase === "completed" || props.remainingMs <= 0) {
    transitionDurationMs.value = 0;
    rotationDeg.value = targetAngle;
    return;
  }

  const duration = Math.max(100, props.remainingMs);
  const elapsedRatio = Math.max(0, 1 - duration / FOOD_PICK_SPIN_DURATION_MS);
  const startAngle = Math.round(targetAngle * elapsedRatio * 0.75);

  transitionDurationMs.value = 0;
  rotationDeg.value = startAngle;

  const first = requestAnimationFrame(() => {
    const second = requestAnimationFrame(() => {
      if (props.phase !== "spinning") return;
      transitionDurationMs.value = duration;
      rotationDeg.value = targetAngle;
    });
    rafIds.push(second);
  });
  rafIds.push(first);
}

watch(
  () => [props.phase, props.winningIndex, props.dishes.length] as const,
  () => {
    syncRotation();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  clearPendingFrames();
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
    <g
      :style="{
        transform: `rotate(${rotationDeg}deg)`,
        transition:
          transitionDurationMs > 0
            ? `transform ${transitionDurationMs}ms cubic-bezier(0.12, 0.8, 0.18, 1)`
            : 'none',
      }"
    >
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
