import { BPS_TOTAL, equalSplitBps, splitRemainderBps } from "../types/weight";

export interface SnapshotEntry {
  membershipId: string;
  weightBps: number;
  shareMinor?: number | null;
}

export interface TemplateSnapshotInput {
  id: string;
  categoryId: string;
  currency: "USD" | "KHR";
  amountMinor: number;
  splitEqually?: boolean;
  memberSnapshot: Array<SnapshotEntry>;
}

export interface DraftRow {
  id: string;
  roomId: string;
  categoryId: string;
  currency: "USD" | "KHR";
  amountMinor: number;
  splitEqually: boolean;
  date: Date;
  paidByMembershipId: string;
  status: "published";
  templateId: string;
  createdByUserId: string;
}

export interface PlannedDraft {
  draft: DraftRow;
  weights: Array<SnapshotEntry>;
}

export interface PlanDraftOptions {
  newEntryId: string;
  roomId: string;
  createdByUserId: string;
  monthStart: Date;
  paidByMembershipId: string;
}

export function pruneSnapshot(
  snapshot: Array<SnapshotEntry>,
  activeMemberIds: ReadonlySet<string>,
  splitEqually = false,
): Array<SnapshotEntry> | null {
  const kept = snapshot.filter((s) => activeMemberIds.has(s.membershipId));
  if (kept.length === 0) {
    return null;
  }
  if (splitEqually) {
    return equalSplitSnapshot(kept.map(({ membershipId }) => membershipId));
  }
  if (kept.length === snapshot.length) {
    return kept;
  }

  if (snapshot.every(hasShareAmount)) {
    const keptAmounts = snapshot.filter(({ membershipId }) => activeMemberIds.has(membershipId));
    const shares = keptAmounts.map(({ shareMinor }) => shareMinor);
    const amount = snapshot.reduce((sum, row) => sum + row.shareMinor, 0);
    if (amount > 0 && shares.every((share) => share === 0)) {
      return null;
    }
    const prorated = allocateProportionally(amount, shares);
    const amounts = new Map<string, number>();
    for (const [index, row] of keptAmounts.entries()) {
      const share = prorated[index];
      if (share === undefined) {
        throw new Error("Missing prorated share");
      }
      amounts.set(row.membershipId, share);
    }
    return amountSplitSnapshot(amounts);
  }

  const rawTotal = kept.reduce((s, e) => s + e.weightBps, 0);
  if (rawTotal === 0) {
    return null;
  }
  if (rawTotal === BPS_TOTAL) {
    return kept;
  }

  const rescaled = kept.map((e) => ({
    membershipId: e.membershipId,
    weightBps: Math.floor((e.weightBps * BPS_TOTAL) / rawTotal),
  }));
  const allocated = rescaled.reduce((s, e) => s + e.weightBps, 0);
  const remainder = BPS_TOTAL - allocated;
  if (remainder > 0 && rescaled[0]) {
    rescaled[0] = { ...rescaled[0], weightBps: rescaled[0].weightBps + remainder };
  }
  return rescaled;
}

export function planDraftForTemplate(
  template: TemplateSnapshotInput,
  activeMemberIds: ReadonlySet<string>,
  options: PlanDraftOptions,
): PlannedDraft | null {
  const weights = pruneSnapshot(template.memberSnapshot, activeMemberIds, template.splitEqually);
  if (!weights) {
    return null;
  }

  return {
    draft: {
      id: options.newEntryId,
      roomId: options.roomId,
      categoryId: template.categoryId,
      currency: template.currency,
      amountMinor: template.amountMinor,
      splitEqually: template.splitEqually ?? false,
      date: options.monthStart,
      paidByMembershipId: options.paidByMembershipId,
      status: "published",
      templateId: template.id,
      createdByUserId: options.createdByUserId,
    },
    weights,
  };
}

export function alreadyMaterialized(
  existingDraftRows: ReadonlyArray<{ templateId: string | null; date: Date | string }>,
  templateId: string,
  monthStart: Date,
  monthEnd: Date,
): boolean {
  const startMs = monthStart.getTime();
  const endMs = monthEnd.getTime();
  for (const row of existingDraftRows) {
    if (row.templateId !== templateId) {
      continue;
    }
    const t = new Date(row.date).getTime();
    if (t >= startMs && t < endMs) {
      return true;
    }
  }
  return false;
}

export function equalSplitSnapshot(memberIds: Array<string>): Array<SnapshotEntry> {
  const base = equalSplitBps(memberIds.length);
  const remainder = splitRemainderBps(memberIds.length);
  return memberIds.map((membershipId, index) => ({
    membershipId,
    weightBps: base + (index < remainder ? 1 : 0),
  }));
}

export function amountSplitSnapshot(shares: ReadonlyMap<string, number>): Array<SnapshotEntry> {
  const ids = [...shares.keys()];
  const amounts = [...shares.values()];
  const weights = amounts.some((amount) => amount > 0)
    ? allocateProportionally(BPS_TOTAL, amounts)
    : equalSplitSnapshot(ids).map(({ weightBps }) => weightBps);
  return Array.from(shares, ([membershipId, shareMinor], index) => {
    const weightBps = weights[index];
    if (weightBps === undefined) {
      throw new Error("Missing share weight");
    }
    return { membershipId, weightBps, shareMinor };
  });
}

function allocateProportionally(total: number, shares: Array<number>): Array<number> {
  if (total === 0) {
    return shares.map(() => 0);
  }
  const divisor = shares.reduce((sum, share) => sum + BigInt(share), BigInt(0));
  let remaining = total;
  const parts = shares.map((share, index) => {
    const numerator = BigInt(total) * BigInt(share);
    const amount = Number(numerator / divisor);
    remaining -= amount;
    return { index, amount, remainder: numerator % divisor };
  });
  const byRemainder = parts.slice().sort((a, b) => Number(b.remainder - a.remainder));
  for (const part of byRemainder.slice(0, remaining)) {
    part.amount++;
  }
  return parts.map(({ amount }) => amount);
}

function hasShareAmount(entry: SnapshotEntry): entry is SnapshotEntry & { shareMinor: number } {
  return entry.shareMinor !== null && entry.shareMinor !== undefined;
}

export function isValidAmountSplit(
  weights: ReadonlyArray<SnapshotEntry>,
  amountMinor: number,
  splitEqually?: boolean,
): boolean {
  if (!weights.some(hasShareAmount)) {
    return true;
  }
  return (
    !splitEqually &&
    weights.every(hasShareAmount) &&
    weights.every(({ shareMinor }) => Number.isSafeInteger(shareMinor) && shareMinor >= 0) &&
    weights.reduce((sum, { shareMinor }) => sum + shareMinor, 0) === amountMinor
  );
}
