import { describe, expect, it } from "vitest";
import {
  DASHBOARD_OVERLAY_NAMES,
  formatLayerHash,
  parseDashboardOverlay,
  parseLayerDepth,
} from "../../shared/utils/overlay-routing";

describe("parseDashboardOverlay", () => {
  it("accepts every valid dashboard overlay name", () => {
    for (const name of DASHBOARD_OVERLAY_NAMES) {
      expect(parseDashboardOverlay(name)).toBe(name);
    }
  });

  it("extracts the first element when given an array", () => {
    expect(parseDashboardOverlay(["ledger", "summary"])).toBe("ledger");
    expect(parseDashboardOverlay(["unknown"])).toBeNull();
  });

  it("returns null for invalid, empty, or missing values", () => {
    expect(parseDashboardOverlay("")).toBeNull();
    expect(parseDashboardOverlay("invalid")).toBeNull();
    expect(parseDashboardOverlay(null)).toBeNull();
    expect(parseDashboardOverlay(undefined)).toBeNull();
    expect(parseDashboardOverlay(123)).toBeNull();
  });
});

describe("formatLayerHash and parseLayerDepth", () => {
  it("formats positive depths as #layer-N and non-positive depths as empty string", () => {
    expect(formatLayerHash(1)).toBe("#layer-1");
    expect(formatLayerHash(3)).toBe("#layer-3");
    expect(formatLayerHash(0)).toBe("");
    expect(formatLayerHash(-2)).toBe("");
  });

  it("parses valid layer hashes and returns 0 for unrelated or invalid hashes", () => {
    expect(parseLayerDepth("#layer-1")).toBe(1);
    expect(parseLayerDepth("#layer-12")).toBe(12);
    expect(parseLayerDepth("")).toBe(0);
    expect(parseLayerDepth("#demo")).toBe(0);
    expect(parseLayerDepth("#layer-0")).toBe(0);
    expect(parseLayerDepth("#layer--1")).toBe(0);
    expect(parseLayerDepth("#layer-abc")).toBe(0);
    expect(parseLayerDepth("#layer-1-extra")).toBe(0);
  });
});
