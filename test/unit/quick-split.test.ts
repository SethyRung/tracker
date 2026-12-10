import { describe, expect, it } from "vitest";
import {
  calculateQuickSplit,
  convertCurrencyMinor,
  DEFAULT_KHR_PER_USD,
} from "../../shared/utils/quick-split";

describe("convertCurrencyMinor", () => {
  it("converts USD cents to KHR rounded to 100 riel", () => {
    expect(convertCurrencyMinor(1000, "USD", 4000)).toEqual({
      currency: "KHR",
      amountMinor: 40_000,
    });
    expect(convertCurrencyMinor(123, "USD", 4050)).toEqual({
      currency: "KHR",
      amountMinor: 5000,
    });
  });

  it("converts KHR riel to USD cents", () => {
    expect(convertCurrencyMinor(40_000, "KHR", 4000)).toEqual({
      currency: "USD",
      amountMinor: 1000,
    });
    expect(convertCurrencyMinor(5000, "KHR", 4100)).toEqual({
      currency: "USD",
      amountMinor: 122,
    });
  });

  it("returns zero when amount or exchange rate is non-positive or invalid", () => {
    expect(convertCurrencyMinor(0, "USD", 4000)).toEqual({ currency: "KHR", amountMinor: 0 });
    expect(convertCurrencyMinor(-500, "USD", 4000)).toEqual({ currency: "KHR", amountMinor: 0 });
    expect(convertCurrencyMinor(1000, "USD", 0)).toEqual({ currency: "KHR", amountMinor: 0 });
    expect(convertCurrencyMinor(1000, "KHR", Number.NaN)).toEqual({
      currency: "USD",
      amountMinor: 0,
    });
  });
});

describe("calculateQuickSplit", () => {
  it("splits USD evenly and converts per-person share to KHR", () => {
    expect(
      calculateQuickSplit({
        amountMinor: 1200,
        currency: "USD",
        people: 3,
        extraPercent: 0,
        rateKhrPerUsd: DEFAULT_KHR_PER_USD,
      }),
    ).toEqual({
      totalMinor: 1200,
      perPersonLabel: "$4.00",
      convertedTotal: { currency: "KHR", amountMinor: 48_000 },
      convertedPerPersonLabel: "៛16,000",
    });
  });

  it("applies tax/tip extraPercent in USD and rounds KHR extraPercent to 100 riel", () => {
    expect(
      calculateQuickSplit({
        amountMinor: 2000,
        currency: "USD",
        people: 2,
        extraPercent: 10,
        rateKhrPerUsd: 4000,
      }),
    ).toEqual({
      totalMinor: 2200,
      perPersonLabel: "$11.00",
      convertedTotal: { currency: "KHR", amountMinor: 88_000 },
      convertedPerPersonLabel: "៛44,000",
    });

    expect(
      calculateQuickSplit({
        amountMinor: 25_000,
        currency: "KHR",
        people: 2,
        extraPercent: 5,
        rateKhrPerUsd: 4000,
      }),
    ).toEqual({
      totalMinor: 26_300,
      perPersonLabel: "~៛13,200",
      convertedTotal: { currency: "USD", amountMinor: 658 },
      convertedPerPersonLabel: "$3.29",
    });
  });

  it("clamps people to at least 1 and handles zero amounts", () => {
    expect(
      calculateQuickSplit({
        amountMinor: 0,
        currency: "USD",
        people: 0,
        extraPercent: 10,
        rateKhrPerUsd: 4000,
      }),
    ).toEqual({
      totalMinor: 0,
      perPersonLabel: "$0.00",
      convertedTotal: { currency: "KHR", amountMinor: 0 },
      convertedPerPersonLabel: "៛0",
    });

    expect(
      calculateQuickSplit({
        amountMinor: 1500,
        currency: "USD",
        people: 0,
        extraPercent: -5,
        rateKhrPerUsd: 4000,
      }).perPersonLabel,
    ).toBe("$15.00");
  });
});
