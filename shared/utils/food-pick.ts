export const FOOD_PICK_SPIN_DURATION_MS = 4500;
export const FOOD_PICK_CRUISE_SPEED_DEG_PER_MS = 1.08;
export const FOOD_PICK_ACCEL_MS = 180;
export const FOOD_PICK_MIN_DECEL_MS = 2000;
export const FOOD_PICK_MAX_DECEL_MS = 4300;
export const FOOD_PICK_DECEL_POWER = 3;
export const FOOD_PICK_SLICE_MARGIN = 0.18;

export interface FoodPickDishSnapshot {
  id: string;
  name: string;
  disabled?: boolean;
}

export type FoodPickSpinPhase = "spinning" | "completed";

export function resolveSpinPhase(
  startedAtMs: number,
  durationMs: number,
  nowMs: number,
): { phase: FoodPickSpinPhase; elapsedMs: number; remainingMs: number } {
  const elapsedMs = Math.max(0, nowMs - startedAtMs);
  const remainingMs = Math.max(0, durationMs - elapsedMs);
  return {
    phase: remainingMs > 0 ? "spinning" : "completed",
    elapsedMs,
    remainingMs,
  };
}

export function clampSlicePosition(slicePosition = 0.5): number {
  return Math.min(1 - FOOD_PICK_SLICE_MARGIN, Math.max(FOOD_PICK_SLICE_MARGIN, slicePosition));
}

export function computeWheelTargetAngle(
  dishCount: number,
  winningIndex: number,
  extraTurns = 6,
  slicePosition = 0.5,
): number {
  if (dishCount <= 0) return 0;
  const normalizedIndex = ((winningIndex % dishCount) + dishCount) % dishCount;
  const sliceAngle = 360 / dishCount;
  const slicePoint = (normalizedIndex + clampSlicePosition(slicePosition)) * sliceAngle;
  const landingOffset = (360 - (slicePoint % 360)) % 360;
  return Math.max(0, extraTurns) * 360 + landingOffset;
}

export function computeNextWheelTargetAngle(
  currentAngle: number,
  dishCount: number,
  winningIndex: number,
  minTurns = 2,
  slicePosition = 0.5,
): number {
  if (dishCount <= 0) return currentAngle;
  const landingOffset = computeWheelTargetAngle(dishCount, winningIndex, 0, slicePosition);
  const minTarget = currentAngle + Math.max(0, minTurns) * 360;
  const candidate = Math.floor(minTarget / 360) * 360 + landingOffset;
  return candidate < minTarget ? candidate + 360 : candidate;
}

export function computeDecelerationPlan(params: {
  currentAngle: number;
  velocityDegPerMs: number;
  dishCount: number;
  winningIndex: number;
  remainingMs: number;
  slicePosition?: number;
}): {
  startAngle: number;
  targetAngle: number;
  durationMs: number;
} {
  const {
    currentAngle,
    velocityDegPerMs,
    dishCount,
    winningIndex,
    remainingMs,
    slicePosition = 0.5,
  } = params;
  const speed = Math.max(0.2, velocityDegPerMs);
  const desiredMs = Math.min(FOOD_PICK_MAX_DECEL_MS, Math.max(FOOD_PICK_MIN_DECEL_MS, remainingMs));
  const idealDelta = (speed * desiredMs) / FOOD_PICK_DECEL_POWER;
  const minTurns = Math.max(2, Math.floor(idealDelta / 360));
  const targetAngle = computeNextWheelTargetAngle(
    currentAngle,
    dishCount,
    winningIndex,
    minTurns,
    slicePosition,
  );
  const delta = Math.max(1, targetAngle - currentAngle);
  const durationMs = (FOOD_PICK_DECEL_POWER * delta) / speed;
  return {
    startAngle: currentAngle,
    targetAngle,
    durationMs,
  };
}

/**
 * Returns dish IDs already picked in the active cycle (most recent winner first).
 */
export function getPickedDishIdsInCycle(
  dishes: FoodPickDishSnapshot[],
  recentWinningIds: string[],
): Set<string> {
  if (dishes.length <= 1) return new Set();

  const currentIds = new Set(dishes.map((dish) => dish.id));
  const cycleSeen = new Set<string>();

  for (let i = recentWinningIds.length - 1; i >= 0; i--) {
    const id = recentWinningIds[i];
    if (!id || !currentIds.has(id)) continue;
    cycleSeen.add(id);
    if (cycleSeen.size >= dishes.length) {
      cycleSeen.clear();
    }
  }

  const mostRecentId = recentWinningIds[0];
  if (cycleSeen.size === 0 && mostRecentId && currentIds.has(mostRecentId)) {
    cycleSeen.add(mostRecentId);
  }

  return cycleSeen;
}

export function getEligibleDishes(
  dishes: FoodPickDishSnapshot[],
  pickedDishIds: ReadonlySet<string>,
): FoodPickDishSnapshot[] {
  return dishes.filter((dish) => !pickedDishIds.has(dish.id));
}
