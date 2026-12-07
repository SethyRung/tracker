export const CURRENCIES = ["USD", "KHR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface Money {
  amount_minor: number;
  currency: Currency;
}

export function formatMoney(money: Money): string {
  const { amount_minor, currency } = money;
  if (currency === "USD") {
    const sign = amount_minor < 0 ? "-" : "";
    const abs = Math.abs(amount_minor);
    const whole = Math.trunc(abs / 100);
    const cents = abs % 100;
    return `${sign}$${whole.toLocaleString("en-US")}.${cents.toString().padStart(2, "0")}`;
  }
  return `${amount_minor < 0 ? "-" : ""}៛${Math.abs(amount_minor).toLocaleString("en-US")}`;
}

export function roundDisplayMinor(amountMinor: number, currency: Currency): number {
  if (currency !== "KHR" || amountMinor === 0) {
    return amountMinor;
  }
  const sign = amountMinor < 0 ? -1 : 1;
  return sign * Math.max(100, Math.round(Math.abs(amountMinor) / 100) * 100);
}

export function formatEqualShare(amountMinor: number, count: number, currency: Currency): string {
  if (count <= 0) {
    return "";
  }
  if (currency === "KHR") {
    if (amountMinor === 0) {
      return formatMoney({ amount_minor: 0, currency: "KHR" });
    }
    const rounded = roundDisplayMinor(Math.round(amountMinor / count), "KHR");
    const exact = rounded * count === amountMinor;
    const formatted = formatMoney({ amount_minor: rounded, currency: "KHR" });
    return exact ? formatted : `~${formatted}`;
  }

  for (let decimals = 2; decimals <= 4; decimals++) {
    const extraFactor = 10 ** (decimals - 2);
    const scaledTotal = amountMinor * extraFactor;
    const perPerson = Math.round(scaledTotal / count);
    if (perPerson * count === scaledTotal) {
      const scale = 10 ** decimals;
      const sign = perPerson < 0 ? "-" : "";
      const abs = Math.abs(perPerson);
      const whole = Math.trunc(abs / scale);
      const frac = abs % scale;
      return `${sign}$${whole.toLocaleString("en-US")}.${frac.toString().padStart(decimals, "0")}`;
    }
  }
  return `~${formatMoney({ amount_minor: Math.round(amountMinor / count), currency: "USD" })}`;
}

export function isValidCurrency(value: unknown): value is Currency {
  return value === "USD" || value === "KHR";
}
