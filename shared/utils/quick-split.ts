import { formatEqualShare, roundDisplayMinor } from "../types/money";
import type { Currency } from "../types/money";

export const DEFAULT_KHR_PER_USD = 4000;
export const EXCHANGE_RATE_PRESETS = [4000, 4050, 4100] as const;
export const EXTRA_PERCENT_PRESETS = [0, 5, 10, 15] as const;

export interface QuickSplitAmount {
  currency: Currency;
  amountMinor: number;
}

export function convertCurrencyMinor(
  amountMinor: number,
  from: Currency,
  rateKhrPerUsd: number,
): QuickSplitAmount {
  const to: Currency = from === "USD" ? "KHR" : "USD";
  if (amountMinor <= 0 || rateKhrPerUsd <= 0 || !Number.isFinite(rateKhrPerUsd)) {
    return { currency: to, amountMinor: 0 };
  }

  if (from === "USD") {
    return {
      currency: "KHR",
      amountMinor: roundDisplayMinor(Math.round((amountMinor / 100) * rateKhrPerUsd), "KHR"),
    };
  }

  return {
    currency: "USD",
    amountMinor: Math.round((amountMinor / rateKhrPerUsd) * 100),
  };
}

export function calculateQuickSplit(input: {
  amountMinor: number;
  currency: Currency;
  people: number;
  extraPercent: number;
  rateKhrPerUsd: number;
}) {
  const people = Math.max(1, Math.trunc(input.people) || 1);
  const extraPercent = Math.max(0, Number.isFinite(input.extraPercent) ? input.extraPercent : 0);

  let totalMinor = 0;
  if (input.amountMinor > 0) {
    if (input.currency === "USD") {
      totalMinor = Math.round(input.amountMinor * (1 + extraPercent / 100));
    } else {
      totalMinor =
        extraPercent > 0
          ? roundDisplayMinor(Math.round(input.amountMinor * (1 + extraPercent / 100)), "KHR")
          : input.amountMinor;
    }
  }

  const convertedTotal = convertCurrencyMinor(totalMinor, input.currency, input.rateKhrPerUsd);

  return {
    totalMinor,
    perPersonLabel: formatEqualShare(totalMinor, people, input.currency),
    convertedTotal,
    convertedPerPersonLabel: formatEqualShare(
      convertedTotal.amountMinor,
      people,
      convertedTotal.currency,
    ),
  };
}
