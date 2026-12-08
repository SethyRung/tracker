import { formatMoney, roundDisplayMinor } from "../types/money";
import type { Currency } from "../types/money";
import { BPS_TOTAL } from "../types/weight";
import type {
  SettlementBalance,
  SettlementEntry,
  SettlementMember,
  SettlementResult,
  SettlementTransfer,
} from "../types/settlement";

export function splitAmount(
  { amountMinor, weights, splitEqually }: Omit<SettlementEntry, "paidByMembershipId">,
  joinedTime: (membershipId: string) => number,
): Map<string, number> {
  const first = weights[0];
  if (!first) {
    return new Map();
  }

  if (first.shareMinor !== null && first.shareMinor !== undefined) {
    return new Map(
      weights.map(({ membershipId, shareMinor }) => {
        if (shareMinor === null || shareMinor === undefined) {
          throw new Error("Missing amount for a custom bill share");
        }
        return [membershipId, shareMinor];
      }),
    );
  }

  if (splitEqually) {
    const base = Math.floor(amountMinor / weights.length);
    const remainder = amountMinor % weights.length;
    const ids = weights.map(({ membershipId }) => membershipId).sort();
    return new Map(ids.map((id, index) => [id, base + (index < remainder ? 1 : 0)]));
  }

  let target = first.membershipId;
  let remainder = amountMinor;
  const shares = new Map<string, number>();
  for (const { membershipId, weightBps } of weights) {
    const share = Math.floor((amountMinor * weightBps) / BPS_TOTAL);
    shares.set(membershipId, share);
    remainder -= share;
    if (joinedTime(membershipId) < joinedTime(target)) {
      target = membershipId;
    }
  }
  if (remainder > 0) {
    shares.set(target, (shares.get(target) ?? 0) + remainder);
  }
  return shares;
}

export function settle(
  entries: ReadonlyArray<SettlementEntry>,
  members: ReadonlyArray<SettlementMember>,
): SettlementResult {
  const paidByMember = new Map<string, number>();
  const owedByMember = new Map<string, number>();
  const clearedNetByMember = new Map<string, number>();
  const joinedAtByMember = new Map(members.map((member) => [member.id, member.joinedAt.getTime()]));
  for (const m of members) {
    paidByMember.set(m.id, 0);
    owedByMember.set(m.id, 0);
  }

  for (const entry of entries) {
    if (!paidByMember.has(entry.paidByMembershipId)) {
      paidByMember.set(entry.paidByMembershipId, 0);
      owedByMember.set(entry.paidByMembershipId, 0);
    }

    paidByMember.set(
      entry.paidByMembershipId,
      (paidByMember.get(entry.paidByMembershipId) ?? 0) + entry.amountMinor,
    );

    if (entry.clearedAt) {
      const payer = entry.paidByMembershipId;
      clearedNetByMember.set(payer, (clearedNetByMember.get(payer) ?? 0) + entry.amountMinor);
    }

    for (const [membershipId, owed] of splitAmount(
      entry,
      (id) => joinedAtByMember.get(id) ?? Number.NaN,
    )) {
      owedByMember.set(membershipId, (owedByMember.get(membershipId) ?? 0) + owed);
      if (entry.clearedAt) {
        clearedNetByMember.set(membershipId, (clearedNetByMember.get(membershipId) ?? 0) - owed);
      }
    }
  }

  const balances: Array<SettlementBalance> = members.map((m) => {
    const paid = paidByMember.get(m.id) ?? 0;
    const owed = owedByMember.get(m.id) ?? 0;
    return {
      membershipId: m.id,
      paid,
      owed,
      net: paid - owed - (clearedNetByMember.get(m.id) ?? 0),
    };
  });

  const transfers = greedyMinTransfers(balances);

  const totalImbalance = balances.reduce((s, b) => s + Math.abs(b.net), 0);

  return { balances, transfers, totalImbalance };
}

export function greedyMinTransfers(
  balances: ReadonlyArray<SettlementBalance>,
): Array<SettlementTransfer> {
  const creditors = balances
    .flatMap((balance) => (balance.net > 0 ? [{ ...balance }] : []))
    .sort((a, b) => b.net - a.net);
  const debtors = balances
    .flatMap((balance) => (balance.net < 0 ? [{ ...balance }] : []))
    .sort((a, b) => a.net - b.net);

  const out: Array<SettlementTransfer> = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const c = creditors[i];
    const d = debtors[j];
    if (!c || !d) {
      break;
    }
    const amount = Math.min(c.net, -d.net);
    if (amount > 0) {
      out.push({
        fromMembershipId: d.membershipId,
        toMembershipId: c.membershipId,
        amountMinor: amount,
      });
      c.net -= amount;
      d.net += amount;
    }
    if (c.net === 0) {
      i++;
    }
    if (d.net === 0) {
      j++;
    }
  }
  return out;
}

const SUBCENT_SCALE = 100;
const KHR_CASH_UNIT = 100;
const KHR_MIN_TRANSFER = 200;

export function suggestSettlementTransfers(
  entries: ReadonlyArray<SettlementEntry>,
  members: ReadonlyArray<SettlementMember>,
  currency: Currency,
): Array<SettlementTransfer> {
  const outstanding = entries.filter(({ clearedAt }) => !clearedAt);
  const scale =
    currency === "USD" &&
    outstanding.reduce((sum, { amountMinor }) => sum + amountMinor, 0) <=
      Number.MAX_SAFE_INTEGER / SUBCENT_SCALE
      ? SUBCENT_SCALE
      : 1;
  const joinedAt = new Map(members.map((member) => [member.id, member.joinedAt.getTime()]));
  const approximateMembers = new Set<string>();
  const preciseEntries = outstanding.map((entry) => {
    const count = entry.weights.length;
    const equal =
      entry.splitEqually && count > 0 && typeof entry.weights[0]?.shareMinor !== "number";
    const cashUnit =
      currency === "KHR" &&
      equal &&
      entry.amountMinor % KHR_CASH_UNIT === 0 &&
      entry.amountMinor >= count * KHR_MIN_TRANSFER
        ? KHR_CASH_UNIT
        : 1;
    const amount = entry.amountMinor * scale;
    const shares = splitAmount(
      { ...entry, amountMinor: equal ? amount / cashUnit : entry.amountMinor },
      (id) => joinedAt.get(id) ?? Number.NaN,
    );

    if (currency === "USD" && equal && amount % count !== 0) {
      approximateMembers.add(entry.paidByMembershipId);
      for (const id of shares.keys()) {
        approximateMembers.add(id);
      }
    }

    return {
      ...entry,
      amountMinor: amount,
      weights: entry.weights.map((weight) => ({
        ...weight,
        shareMinor: (shares.get(weight.membershipId) ?? 0) * (equal ? cashUnit : scale),
      })),
    };
  });

  return settle(preciseEntries, members).transfers.map((transfer) => ({
    ...transfer,
    amountMinor: Math.round(transfer.amountMinor / scale),
    ...(scale === SUBCENT_SCALE &&
      transfer.amountMinor % scale !== 0 && { amountTenThousandths: transfer.amountMinor }),
    ...((approximateMembers.has(transfer.fromMembershipId) ||
      approximateMembers.has(transfer.toMembershipId)) && { approximate: true }),
  }));
}

type TransferAmount = Pick<
  SettlementTransfer,
  "amountMinor" | "amountTenThousandths" | "approximate"
>;

export function formatSuggestedTransfer(
  { amountMinor, amountTenThousandths, approximate }: TransferAmount,
  currency: Currency,
): string {
  if (currency === "KHR" && amountMinor > 0) {
    const cashAmount = Math.max(KHR_MIN_TRANSFER, roundDisplayMinor(amountMinor, currency));
    return `${cashAmount === amountMinor ? "" : "~"}${formatMoney({ amount_minor: cashAmount, currency })}`;
  }
  if (!approximate && amountTenThousandths !== undefined) {
    const remainder = amountTenThousandths % SUBCENT_SCALE;
    const cents = (amountTenThousandths - remainder) / SUBCENT_SCALE;
    const formatted = formatMoney({ amount_minor: cents, currency });
    const suffix = remainder ? String(remainder).padStart(2, "0").replace(/0$/, "") : "";
    return formatted + suffix;
  }
  return `${approximate ? "~" : ""}${formatMoney({ amount_minor: amountMinor, currency })}`;
}

export function formatSuggestedTransferTotal(
  transfers: ReadonlyArray<TransferAmount>,
  currency: Currency,
): string {
  const approximate = transfers.some((transfer) => transfer.approximate);
  if (!transfers.some((transfer) => transfer.amountTenThousandths !== undefined)) {
    const amountMinor = transfers.reduce((sum, transfer) => sum + transfer.amountMinor, 0);
    return formatSuggestedTransfer({ amountMinor, approximate }, currency);
  }
  const amountTenThousandths = transfers.reduce(
    (sum, transfer) =>
      sum + (transfer.amountTenThousandths ?? transfer.amountMinor * SUBCENT_SCALE),
    0,
  );
  return formatSuggestedTransfer(
    {
      amountMinor: Math.round(amountTenThousandths / SUBCENT_SCALE),
      amountTenThousandths,
      approximate,
    },
    currency,
  );
}
