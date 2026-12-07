import { asc, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { user } from "#auth/schema";
import { roundDisplayMinor } from "../../../../../shared/types/money";

export interface SettleMemberView {
  membershipId: string;
  name: string;
  color: string | null;
  paid: number;
  paidFormatted: string;
  owed: number;
  owedFormatted: string;
  balance: number;
  balanceFormatted: string;
  newBalance: number;
  newBalanceFormatted: string;
}

export interface SettleTransferView {
  fromMembershipId: string;
  fromName: string;
  toMembershipId: string;
  toName: string;
  amountMinor: number;
  amountFormatted: string;
}

export interface SettleCurrencyView {
  currency: Currency;
  members: Array<SettleMemberView>;
  suggestTransfer: Array<SettleTransferView>;
  totalImbalance: number;
  totalImbalanceFormatted: string;
  isSettled: boolean;
  hasActivity: boolean;
}

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const yyyymm = getMonthKeyParam(event);
  if (!isValidMonthKey(yyyymm)) {
    return invalidMonthKeyResponse(yyyymm);
  }

  await requireRoomContext(event, roomId);

  const [plans, memberRows, mergedMembers] = await Promise.all([
    settleRoom({ roomId, yyyymm }),
    db
      .select({
        id: schema.roomMemberships.id,
        nickname: schema.roomMemberships.nickname,
        color: schema.roomMemberships.color,
        userName: user.name,
      })
      .from(schema.roomMemberships)
      .leftJoin(user, eq(user.id, schema.roomMemberships.userId))
      .where(eq(schema.roomMemberships.roomId, roomId))
      .orderBy(asc(schema.roomMemberships.joinedAt)),
    db.query.memberMerges.findMany({
      columns: { sourceMembershipId: true },
      where: (merge, { eq }) => eq(merge.roomId, roomId),
    }),
  ]);

  const memberById = new Map(memberRows.map((m) => [m.id, m]));
  const mergedMemberIds = new Set(mergedMembers.map((member) => member.sourceMembershipId));
  const nameOf = (membershipId: string) => {
    const m = memberById.get(membershipId);
    return m ? (m.nickname ?? m.userName ?? "Removed member") : "Removed member";
  };
  const colorOf = (membershipId: string) => memberById.get(membershipId)?.color ?? null;

  const toView = (currency: Currency, result: SettlementResult): SettleCurrencyView => {
    const fmt = (amountMinor: number) => formatMoney({ amount_minor: amountMinor, currency });

    const settledDelta = new Map<string, number>();
    for (const t of result.transfers) {
      settledDelta.set(
        t.fromMembershipId,
        (settledDelta.get(t.fromMembershipId) ?? 0) + t.amountMinor,
      );
      settledDelta.set(t.toMembershipId, (settledDelta.get(t.toMembershipId) ?? 0) - t.amountMinor);
    }

    const members = result.balances
      .filter(
        (balance) =>
          !mergedMemberIds.has(balance.membershipId) || balance.paid !== 0 || balance.owed !== 0,
      )
      .map((b): SettleMemberView => {
        const newBalance = b.net + (settledDelta.get(b.membershipId) ?? 0);
        return {
          membershipId: b.membershipId,
          name: nameOf(b.membershipId),
          color: colorOf(b.membershipId),
          paid: b.paid,
          paidFormatted: fmt(b.paid),
          owed: b.owed,
          owedFormatted: fmt(roundDisplayMinor(b.owed, currency)),
          balance: b.net,
          balanceFormatted: fmt(roundDisplayMinor(b.net, currency)),
          newBalance,
          newBalanceFormatted: fmt(roundDisplayMinor(newBalance, currency)),
        };
      })
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

    const suggestTransfer = result.transfers.map((t): SettleTransferView => ({
      fromMembershipId: t.fromMembershipId,
      fromName: nameOf(t.fromMembershipId),
      toMembershipId: t.toMembershipId,
      toName: nameOf(t.toMembershipId),
      amountMinor: t.amountMinor,
      amountFormatted: fmt(roundDisplayMinor(t.amountMinor, currency)),
    }));

    return {
      currency,
      members,
      suggestTransfer,
      totalImbalance: result.totalImbalance,
      totalImbalanceFormatted: fmt(roundDisplayMinor(result.totalImbalance, currency)),
      isSettled: members.every((m) => m.balance === 0),
      hasActivity: members.some((m) => m.paid !== 0 || m.owed !== 0),
    };
  };

  return createResponse(
    { code: ApiResponseCode.Success },
    {
      yyyymm,
      usd: toView("USD", plans.USD.result),
      khr: toView("KHR", plans.KHR.result),
    },
  );
});
