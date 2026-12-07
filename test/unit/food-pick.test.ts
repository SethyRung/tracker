import { describe, expect, test } from "vitest";
import { dayKey, msUntilNextPhnomPenhMidnight } from "../../shared/utils/date";
import {
  FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
  FOOD_PICK_DECEL_POWER,
  FOOD_PICK_MIN_DECEL_MS,
  FOOD_PICK_SLICE_MARGIN,
  FOOD_PICK_SPIN_DURATION_MS,
  computeDecelerationPlan,
  computeNextWheelTargetAngle,
  computeWheelTargetAngle,
  getEligibleDishes,
  getPickedDishIdsInCycle,
  resolveSpinPhase,
} from "../../shared/utils/food-pick";

describe("food pick date helpers", () => {
  test("dayKey flips at Phnom Penh midnight (17:00 UTC)", () => {
    expect(dayKey(new Date("2026-08-15T16:59:59.999Z"))).toBe("2026-08-15");
    expect(dayKey(new Date("2026-08-15T17:00:00.000Z"))).toBe("2026-08-16");
  });

  test("msUntilNextPhnomPenhMidnight calculates remaining milliseconds until 00:00 ICT", () => {
    expect(msUntilNextPhnomPenhMidnight(new Date("2026-08-15T16:59:00.000Z"))).toBe(60_000);
    expect(msUntilNextPhnomPenhMidnight(new Date("2026-08-15T17:00:00.000Z"))).toBe(86_400_000);
  });
});

describe("food pick wheel helpers", () => {
  test("resolveSpinPhase tracks spinning, late arrival, and completed phases", () => {
    const startedAt = 1_000_000;
    expect(resolveSpinPhase(startedAt, FOOD_PICK_SPIN_DURATION_MS, startedAt)).toEqual({
      phase: "spinning",
      elapsedMs: 0,
      remainingMs: 4500,
    });
    expect(resolveSpinPhase(startedAt, FOOD_PICK_SPIN_DURATION_MS, startedAt + 2000)).toEqual({
      phase: "spinning",
      elapsedMs: 2000,
      remainingMs: 2500,
    });
    expect(resolveSpinPhase(startedAt, FOOD_PICK_SPIN_DURATION_MS, startedAt + 4500)).toEqual({
      phase: "completed",
      elapsedMs: 4500,
      remainingMs: 0,
    });
    expect(resolveSpinPhase(startedAt, FOOD_PICK_SPIN_DURATION_MS, startedAt + 9000)).toEqual({
      phase: "completed",
      elapsedMs: 9000,
      remainingMs: 0,
    });
  });

  test("computeWheelTargetAngle deterministically aligns slice center under top pointer", () => {
    expect(computeWheelTargetAngle(0, 0)).toBe(0);
    expect(computeWheelTargetAngle(4, 0, 6)).toBe(6 * 360 + 315);
    expect(computeWheelTargetAngle(4, 2, 6)).toBe(6 * 360 + 135);
    expect(computeWheelTargetAngle(1, 0, 6)).toBe(6 * 360 + 180);
  });

  test("computeWheelTargetAngle keeps custom slice positions safely inside slice bounds", () => {
    // 4 slices -> 90 deg each; slice 0 covers [0, 90], margin 0.18 -> [16.2, 73.8]
    const lowAngle = computeWheelTargetAngle(4, 0, 0, 0);
    const highAngle = computeWheelTargetAngle(4, 0, 0, 1);
    const wheelDegLow = (360 - (lowAngle % 360)) % 360;
    const wheelDegHigh = (360 - (highAngle % 360)) % 360;
    expect(wheelDegLow).toBeCloseTo(FOOD_PICK_SLICE_MARGIN * 90, 5);
    expect(wheelDegHigh).toBeCloseTo((1 - FOOD_PICK_SLICE_MARGIN) * 90, 5);
  });

  test("computeNextWheelTargetAngle advances forward from currentAngle into the winning slice", () => {
    const target = computeNextWheelTargetAngle(1420, 10, 3, 2, 0.25);
    expect(target).toBeGreaterThanOrEqual(1420 + 2 * 360);
    expect(target).toBeLessThan(1420 + 3 * 360);
    // Slice 3 of 10 covers [108, 144]; 0.25 within slice = 108 + 9 = 117
    const wheelDegUnderNeedle = (360 - (target % 360)) % 360;
    expect(wheelDegUnderNeedle).toBeCloseTo(117, 5);
  });

  test("computeDecelerationPlan matches initial velocity and decelerates smoothly even when remainingMs is 0", () => {
    const slowPlan = computeDecelerationPlan({
      currentAngle: 2500,
      velocityDegPerMs: FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
      dishCount: 10,
      winningIndex: 4,
      remainingMs: 0,
      slicePosition: 0.7,
    });
    expect(slowPlan.startAngle).toBe(2500);
    expect(slowPlan.targetAngle).toBeGreaterThanOrEqual(2500 + 2 * 360);
    expect(slowPlan.durationMs).toBeGreaterThanOrEqual(FOOD_PICK_MIN_DECEL_MS);
    const initialSpeed =
      (FOOD_PICK_DECEL_POWER * (slowPlan.targetAngle - slowPlan.startAngle)) / slowPlan.durationMs;
    expect(initialSpeed).toBeCloseTo(FOOD_PICK_CRUISE_SPEED_DEG_PER_MS, 6);

    const fastPlan = computeDecelerationPlan({
      currentAngle: 120,
      velocityDegPerMs: FOOD_PICK_CRUISE_SPEED_DEG_PER_MS,
      dishCount: 10,
      winningIndex: 4,
      remainingMs: 4300,
      slicePosition: 0.3,
    });
    expect(fastPlan.durationMs).toBeGreaterThan(slowPlan.durationMs);
  });

  test("only eligible dishes can win before and after a cycle resets", () => {
    const dishes = [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ];

    const eligibleIds = (recent: Array<string>) =>
      getEligibleDishes(dishes, getPickedDishIdsInCycle(dishes, recent)).map((dish) => dish.id);
    expect(eligibleIds([])).toEqual(["a", "b", "c"]);
    expect(eligibleIds(["b", "a"])).toEqual(["c"]);
    expect(eligibleIds(["c", "b", "a"])).toEqual(["a", "b"]);
    expect(eligibleIds(["a", "c", "b", "a"])).toEqual(["b", "c"]);
    expect(eligibleIds(["removed", "b", "a"])).toEqual(["c"]);
  });

  test("the last remaining dish stays eligible for another spin", () => {
    const dishes = [{ id: "a", name: "A" }];
    expect(getEligibleDishes(dishes, getPickedDishIdsInCycle(dishes, ["a"]))).toEqual(dishes);
  });
});
