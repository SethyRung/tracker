import { describe, expect, it } from "vitest";
import {
  formatEqualShare,
  formatMoney,
  isValidCurrency,
  roundDisplayMinor,
} from "../../shared/types/money";

describe("money", () => {
  describe("formatMoney", () => {
    it("formats USD with two decimals and thousands separator", () => {
      expect(formatMoney({ amount_minor: 123_456, currency: "USD" })).toBe("$1,234.56");
    });

    it("formats USD with leading zero cents", () => {
      expect(formatMoney({ amount_minor: 100, currency: "USD" })).toBe("$1.00");
      expect(formatMoney({ amount_minor: 105, currency: "USD" })).toBe("$1.05");
    });

    it("formats USD zero", () => {
      expect(formatMoney({ amount_minor: 0, currency: "USD" })).toBe("$0.00");
    });

    it("formats KHR with thousands separator and no decimals", () => {
      expect(formatMoney({ amount_minor: 1_234_567, currency: "KHR" })).toBe("៛1,234,567");
    });

    it("formats KHR zero", () => {
      expect(formatMoney({ amount_minor: 0, currency: "KHR" })).toBe("៛0");
    });

    it("formats negative USD with leading minus", () => {
      expect(formatMoney({ amount_minor: -123_456, currency: "USD" })).toBe("-$1,234.56");
    });

    it("formats negative KHR with leading minus (consistent with USD)", () => {
      expect(formatMoney({ amount_minor: -5000, currency: "KHR" })).toBe("-៛5,000");
    });

    it("handles very large KHR amounts without float drift", () => {
      // oxlint-disable-next-line no-loss-of-precision
      const huge = 9_007_199_254_740_993;
      expect(formatMoney({ amount_minor: huge, currency: "KHR" })).toBe(
        `៛${huge.toLocaleString("en-US")}`,
      );
    });
  });

  describe("roundDisplayMinor", () => {
    it("leaves USD amounts unchanged", () => {
      expect(roundDisplayMinor(167, "USD")).toBe(167);
      expect(roundDisplayMinor(-167, "USD")).toBe(-167);
    });

    it("rounds non-zero KHR amounts to 100-riel increments with minimum 100", () => {
      expect(roundDisplayMinor(0, "KHR")).toBe(0);
      expect(roundDisplayMinor(1667, "KHR")).toBe(1700);
      expect(roundDisplayMinor(1666, "KHR")).toBe(1700);
      expect(roundDisplayMinor(40, "KHR")).toBe(100);
      expect(roundDisplayMinor(-1667, "KHR")).toBe(-1700);
      expect(roundDisplayMinor(-40, "KHR")).toBe(-100);
    });
  });

  describe("formatEqualShare", () => {
    it("uses 2 decimals when exact in cents", () => {
      expect(formatEqualShare(600, 6, "USD")).toBe("$1.00");
    });

    it("expands dynamically to 3 or 4 decimals when exact", () => {
      expect(formatEqualShare(100, 8, "USD")).toBe("$0.125");
      expect(formatEqualShare(100, 16, "USD")).toBe("$0.0625");
    });

    it("rounds non-exact USD shares beyond 4 decimals to 2 decimals with ~ prefix", () => {
      expect(formatEqualShare(700, 6, "USD")).toBe("~$1.17");
    });

    it("formats exact and 100-riel rounded KHR shares", () => {
      expect(formatEqualShare(0, 6, "KHR")).toBe("៛0");
      expect(formatEqualShare(6000, 6, "KHR")).toBe("៛1,000");
      expect(formatEqualShare(7000, 6, "KHR")).toBe("~៛1,200");
      expect(formatEqualShare(100, 6, "KHR")).toBe("~៛100");
    });

    it("returns empty string for zero attendees", () => {
      expect(formatEqualShare(700, 0, "USD")).toBe("");
    });
  });

  describe("isValidCurrency", () => {
    it("accepts USD and KHR", () => {
      expect(isValidCurrency("USD")).toBe(true);
      expect(isValidCurrency("KHR")).toBe(true);
    });

    it("rejects other values", () => {
      expect(isValidCurrency("usd")).toBe(false);
      expect(isValidCurrency("EUR")).toBe(false);
      expect(isValidCurrency("")).toBe(false);
      expect(isValidCurrency(null)).toBe(false);
      expect(isValidCurrency(undefined)).toBe(false);
      expect(isValidCurrency(42)).toBe(false);
    });
  });
});
