export const FOOD_PICK_SPIN_DURATION_MS = 4500;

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

export function computeWheelTargetAngle(
  dishCount: number,
  winningIndex: number,
  extraTurns = 6,
): number {
  if (dishCount <= 0) return 0;
  const normalizedIndex = ((winningIndex % dishCount) + dishCount) % dishCount;
  const sliceAngle = 360 / dishCount;
  const sliceCenter = (normalizedIndex + 0.5) * sliceAngle;
  const landingOffset = (360 - (sliceCenter % 360)) % 360;
  return Math.max(0, extraTurns) * 360 + landingOffset;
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
