import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";

export interface CurrencyPlan {
  currency: Currency;
  result: SettlementResult;
  transfers: Array<SettlementTransfer>;
}

export interface SettleOptions {
  roomId: string;
  yyyymm: string;
}

export async function settleRoom(
  options: SettleOptions,
): Promise<{ USD: CurrencyPlan; KHR: CurrencyPlan }> {
  const { start, end } = monthRange(options.yyyymm);

  const memberRows = await db
    .select({
      id: schema.roomMemberships.id,
      joinedAt: schema.roomMemberships.joinedAt,
      leftAt: schema.roomMemberships.leftAt,
    })
    .from(schema.roomMemberships)
    .where(eq(schema.roomMemberships.roomId, options.roomId))
    .orderBy(asc(schema.roomMemberships.joinedAt));

  const members: Array<SettlementMember> = memberRows.map((m) => ({
    id: m.id,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
  }));

  const entryRows = await db
    .select({
      id: schema.entries.id,
      currency: schema.entries.currency,
      amountMinor: schema.entries.amountMinor,
      paidByMembershipId: schema.entries.paidByMembershipId,
      splitEqually: schema.entries.splitEqually,
      clearedAt: schema.entries.clearedAt,
    })
    .from(schema.entries)
    .where(
      and(
        eq(schema.entries.roomId, options.roomId),
        eq(schema.entries.status, "published"),
        gte(schema.entries.date, start.toDate()),
        lt(schema.entries.date, end.toDate()),
      ),
    );

  const finalWeightRows = entryRows.length
    ? await db
        .select({
          entryId: schema.entryWeights.entryId,
          membershipId: schema.entryWeights.membershipId,
          weightBps: schema.entryWeights.weightBps,
          shareMinor: schema.entryWeights.shareMinor,
        })
        .from(schema.entryWeights)
        .where(
          inArray(
            schema.entryWeights.entryId,
            entryRows.map((e) => e.id),
          ),
        )
    : [];

  const weightsByEntry = new Map<string, Array<(typeof finalWeightRows)[number]>>();
  for (const w of finalWeightRows) {
    const list = weightsByEntry.get(w.entryId) ?? [];
    list.push(w);
    weightsByEntry.set(w.entryId, list);
  }

  const toSettlementEntries = (currency: "USD" | "KHR"): Array<SettlementEntry> =>
    entryRows
      .filter((e) => e.currency === currency)
      .map((e) => ({
        amountMinor: Number(e.amountMinor),
        paidByMembershipId: e.paidByMembershipId,
        splitEqually: e.splitEqually,
        clearedAt: e.clearedAt,
        weights: weightsByEntry.get(e.id) ?? [],
      }));

  const plan = (currency: Currency): CurrencyPlan => {
    const entries = toSettlementEntries(currency);
    return {
      currency,
      result: settle(entries, members),
      transfers: suggestSettlementTransfers(entries, members, currency),
    };
  };
  return { USD: plan("USD"), KHR: plan("KHR") };
}
