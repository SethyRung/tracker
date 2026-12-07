import { BPS_TOTAL } from "../types/weight";
import type { SnapshotEntry } from "./recurring";

export interface SettlementEntry {
  amountMinor: number;
  paidByMembershipId: string;
  splitEqually?: boolean;
  clearedAt?: Date | string | null;
  weights: ReadonlyArray<SnapshotEntry>;
}

export interface SettlementMember {
  id: string;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface SettlementBalance {
  membershipId: string;
  paid: number;
  owed: number;
  net: number;
}

export interface SettlementTransfer {
  fromMembershipId: string;
  toMembershipId: string;
  amountMinor: number;
}

export interface SettlementResult {
  balances: SettlementBalance[];
  transfers: SettlementTransfer[];

  totalImbalance: number;
}

export function splitAmount(
  { amountMinor, weights, splitEqually }: Omit<SettlementEntry, "paidByMembershipId">,
  joinedTime: (membershipId: string) => number,
): Map<string, number> {
  const first = weights[0];
  if (!first) return new Map();

  if (first.shareMinor != null) {
    return new Map(weights.map(({ membershipId, shareMinor }) => [membershipId, shareMinor!]));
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
    if (joinedTime(membershipId) < joinedTime(target)) target = membershipId;
  }
  if (remainder > 0) shares.set(target, shares.get(target)! + remainder);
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

  const balances: SettlementBalance[] = members.map((m) => {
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
): SettlementTransfer[] {
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.net - a.net);
  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ ...b }))
    .sort((a, b) => a.net - b.net);

  const out: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const c = creditors[i]!;
    const d = debtors[j]!;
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
    if (c.net === 0) i++;
    if (d.net === 0) j++;
  }
  return out;
}
