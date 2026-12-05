import { describe, expect, test } from "vitest";
import { dayKey, msUntilNextPhnomPenhMidnight } from "../../shared/utils/date";
import {
  FOOD_PICK_SPIN_DURATION_MS,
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

  test("only eligible dishes can win before and after a cycle resets", () => {
    const dishes = [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ];

    const eligibleIds = (recent: string[]) =>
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
