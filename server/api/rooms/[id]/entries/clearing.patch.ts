import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { user } from "#auth/schema";
import { z } from "zod";
import { buildOverviewSettlement } from "../../../../../shared/utils/overview";
import type { ClearingResult } from "../../../../../shared/utils/overview";
import { withDbTransaction } from "../../../../utils/db-transaction";

const entryId = z.string().min(1);
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("clear"), entryIds: z.array(entryId).min(1) }),
  z.object({ action: z.literal("request_undo"), entryId }),
  z.object({
    action: z.enum(["approve_undo", "decline_undo"]),
    entryId,
    requestedAt: z.coerce.date(),
  }),
]);

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const ctx = await requireRoomContext(event, roomId);
  const body = await readValidatedBody(event, (value) => bodySchema.parse(value));
  const entryIds = body.action === "clear" ? [...new Set(body.entryIds)] : [body.entryId];

  return withDbTransaction(async (tx) => {
    await lockRoomForMonthWrites(tx, roomId);
    const caller = await tx.query.roomMemberships.findFirst({
      columns: { role: true },
      where: (member, { and, eq }) =>
        and(eq(member.id, ctx.membership.id), eq(member.isActive, true)),
    });
    if (!caller) {
      return createResponse({ code: ApiResponseCode.Forbidden });
    }

    const entries = await tx
      .select()
      .from(schema.entries)
      .where(and(eq(schema.entries.roomId, roomId), inArray(schema.entries.id, entryIds)))
      .orderBy(asc(schema.entries.id))
      .for("update");
    if (entries.length !== entryIds.length) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Bill not found." });
    }
    const review = body.action === "approve_undo" || body.action === "decline_undo";
    const allowed = review
      ? caller.role === "admin"
      : entries.every((entry) => entry.paidByMembershipId === ctx.membership.id);
    if (!allowed) {
      return createResponse({
        code: ApiResponseCode.Forbidden,
        message: review
          ? "Only a room admin can review an undo request."
          : "Only the roommate who paid a bill can clear it or request to undo the clear.",
      });
    }
    if (entries.some((entry) => entry.status !== "published")) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Publish the bill before clearing it.",
      });
    }
    for (const month of new Set(entries.map((entry) => monthKey(entry.date)))) {
      const closed = await closedMonthResponse(roomId, month, tx);
      if (closed) {
        return closed;
      }
    }

    const now = new Date();
    if (body.action === "clear") {
      const uncleared = entries.filter((entry) => !entry.clearedAt);
      const currencies = new Set(entries.map((entry) => entry.currency));
      if (!uncleared.length) {
        return createResponse({ code: ApiResponseCode.Success }, {
          clearedAt: null,
          bills: [],
          plans: [...currencies].map((currency) => ({ currency, suggestTransfer: [] })),
        } satisfies ClearingResult);
      }

      const unclearedIds = uncleared.map((entry) => entry.id);
      const weights = await tx.query.entryWeights.findMany({
        where: (weight, { inArray }) => inArray(weight.entryId, unclearedIds),
      });
      const weightsByEntry = new Map<string, typeof weights>();
      for (const weight of weights) {
        const group = weightsByEntry.get(weight.entryId) ?? [];
        group.push(weight);
        weightsByEntry.set(weight.entryId, group);
      }
      const members = await tx
        .select({ membership: schema.roomMemberships, userName: user.name })
        .from(schema.roomMemberships)
        .leftJoin(user, eq(user.id, schema.roomMemberships.userId))
        .where(eq(schema.roomMemberships.roomId, roomId))
        .orderBy(asc(schema.roomMemberships.joinedAt), asc(schema.roomMemberships.id));
      const settlement = buildOverviewSettlement(
        uncleared.map((entry) => ({ ...entry, weights: weightsByEntry.get(entry.id) ?? [] })),
        members.map(({ membership, userName }) => ({ ...membership, userName: userName ?? "" })),
      );
      const categoryIds = [
        ...new Set(uncleared.flatMap(({ categoryId }) => (categoryId ? [categoryId] : []))),
      ];
      const categories = categoryIds.length
        ? await tx.query.categories.findMany({
            columns: { id: true, name: true },
            where: (category, { and, eq, inArray }) =>
              and(eq(category.roomId, roomId), inArray(category.id, categoryIds)),
          })
        : [];
      const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
      const payer = members.find(({ membership }) => membership.id === ctx.membership.id);
      const bills = uncleared
        .sort(
          (a, b) =>
            b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime(),
        )
        .map(({ id, date, notes, categoryId, currency, amountMinor }) => ({
          id,
          date: date.toISOString(),
          notes,
          categoryName: categoryId ? (categoryNames.get(categoryId) ?? null) : null,
          paidBy: payer?.membership.nickname || payer?.userName || "",
          currency,
          amountMinor,
        }));
      await tx
        .update(schema.entries)
        .set({ clearedAt: now, updatedAt: now })
        .where(and(inArray(schema.entries.id, unclearedIds), isNull(schema.entries.clearedAt)));
      const plans = [settlement.usd, settlement.khr].flatMap(({ currency, suggestTransfer }) =>
        currencies.has(currency) ? [{ currency, suggestTransfer }] : [],
      );
      return createResponse({ code: ApiResponseCode.Success }, {
        clearedAt: now.toISOString(),
        bills,
        plans,
      } satisfies ClearingResult);
    }

    const [entry] = entries;
    if (!entry) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Bill not found." });
    }
    if (!entry.clearedAt) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Bill is not cleared.",
      });
    }
    if (body.action === "request_undo") {
      if (!entry.clearUndoRequestedAt) {
        await tx
          .update(schema.entries)
          .set({ clearUndoRequestedAt: now, updatedAt: now })
          .where(eq(schema.entries.id, entry.id));
      }
      return createResponse({ code: ApiResponseCode.Success }, true);
    }

    if (entry.clearUndoRequestedAt?.getTime() !== body.requestedAt.getTime()) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "This undo request has changed. Refresh the ledger to see its current status.",
      });
    }
    await tx
      .update(schema.entries)
      .set({
        clearUndoRequestedAt: null,
        clearedAt: body.action === "approve_undo" ? null : entry.clearedAt,
        updatedAt: now,
      })
      .where(eq(schema.entries.id, entry.id));
    return createResponse({ code: ApiResponseCode.Success }, true);
  });
});
