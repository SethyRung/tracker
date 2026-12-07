import type { Currency } from "#shared/types/money";
import { amountSplitSnapshot, equalSplitSnapshot } from "#shared/utils/recurring";
import { splitAmount } from "#shared/utils/settle";
import type { SettlementEntry } from "#shared/utils/settle";

export function useBillShares(
  attendees: () => Array<string>,
  currency: () => Currency,
  billAmount: () => number | undefined,
) {
  const { t } = useI18n();
  const custom = ref<Map<string, string> | null>(null);
  const splitEqually = computed(() => custom.value === null);
  const billMinor = computed(() => toAmountMinor(currency(), billAmount() ?? 0));
  const equalWeights = computed(() => equalSplitSnapshot(attendees()));
  const equalShares = computed(() =>
    splitAmount(
      {
        amountMinor: Math.max(0, billMinor.value),
        weights: equalWeights.value,
        splitEqually: true,
      },
      () => Number.NaN,
    ),
  );

  function shareValue(id: string) {
    if (custom.value) {
      return custom.value.get(id) ?? "0";
    }
    return String(toAmountMajor(currency(), equalShares.value.get(id) ?? 0));
  }

  function setShare(id: string, value: string | number | null) {
    custom.value ??= new Map(attendees().map((id) => [id, shareValue(id)]));
    custom.value.set(id, String(value ?? ""));
  }

  function enableCustomSplit() {
    custom.value ??= new Map(attendees().map((id) => [id, shareValue(id)]));
  }

  function resetShares() {
    custom.value = null;
  }

  const equalShareLabel = computed(() =>
    formatEqualShare(Math.max(0, billMinor.value), attendees().length, currency()),
  );

  function loadShares(
    entry: Omit<SettlementEntry, "paidByMembershipId">,
    joinedTime: (id: string) => number,
  ) {
    if (entry.splitEqually) {
      resetShares();
      return;
    }
    custom.value = new Map(
      [...splitAmount(entry, joinedTime)].map(([id, amount]) => [
        id,
        String(toAmountMajor(currency(), amount)),
      ]),
    );
  }

  const amounts = computed(() => {
    const shares = new Map<string, number>();
    let complete = true;
    for (const id of attendees()) {
      const value = shareValue(id);
      const amount = Number(value);
      const minor = toAmountMinor(currency(), amount);
      if (
        value === "" ||
        minor < 0 ||
        !Number.isSafeInteger(minor) ||
        toAmountMajor(currency(), minor) !== amount
      ) {
        complete = false;
        continue;
      }
      shares.set(id, minor);
    }
    return { shares, complete };
  });

  const shareState = computed(() => {
    const total = [...amounts.value.shares.values()].reduce((sum, share) => sum + share, 0);
    const valid = amounts.value.complete && attendees().length > 0 && total === billMinor.value;
    return {
      valid,
      label: t("common.allocated_amount", {
        allocated: formatMoney({ amount_minor: total, currency: currency() }),
        total: formatMoney({ amount_minor: billMinor.value, currency: currency() }),
      }),
      icon: valid ? "i-lucide-check" : "i-lucide-circle-alert",
    };
  });

  function splitWeights() {
    return splitEqually.value ? equalWeights.value : amountSplitSnapshot(amounts.value.shares);
  }

  return {
    shareState,
    shareValue,
    setShare,
    enableCustomSplit,
    loadShares,
    resetShares,
    splitEqually,
    equalShareLabel,
    splitWeights,
  };
}
