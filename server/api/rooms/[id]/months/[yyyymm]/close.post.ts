import { and, eq, gte, isNotNull, lt } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { user } from "#auth/schema";
import { withDbTransaction } from "../../../../../utils/db-transaction";
import {
  findRoomNotificationRecipients,
  recordNotifications,
  sendNotificationPush,
} from "../../../../../utils/notifications";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const yyyymm = getMonthKeyParam(event);
  if (!isValidMonthKey(yyyymm)) {
    return invalidMonthKeyResponse(yyyymm);
  }

  const ctx = await requireRoomAdmin(event, roomId);

  const outcome = await withDbTransaction(async (tx) => {
    await lockRoomForMonthWrites(tx, roomId);
    const { start, end } = monthRange(yyyymm);
    const [pending] = await tx
      .select({ id: schema.entries.id })
      .from(schema.entries)
      .where(
        and(
          eq(schema.entries.roomId, roomId),
          gte(schema.entries.date, start.toDate()),
          lt(schema.entries.date, end.toDate()),
          isNotNull(schema.entries.clearUndoRequestedAt),
        ),
      )
      .limit(1);
    if (pending) {
      return {
        response: createResponse({
          code: ApiResponseCode.InvalidRequest,
          message: "Review the pending bill undo requests in Ledger before closing this month.",
        }),
        notification: undefined,
      };
    }
    const now = new Date();
    const changes = {
      status: "closed" as const,
      closedAt: now,
      closedByUserId: ctx.userId,
      updatedAt: now,
    };
    const [updated] = await tx
      .insert(schema.monthSnapshots)
      .values({ id: newId(), roomId, yyyymm, ...changes })
      .onConflictDoUpdate({
        target: [schema.monthSnapshots.roomId, schema.monthSnapshots.yyyymm],
        set: changes,
      })
      .returning();
    if (!updated) {
      throw new Error("Closing the month did not return a snapshot");
    }

    const recipients = await findRoomNotificationRecipients(tx, roomId, ctx.userId);
    const actor =
      ctx.membership?.nickname ||
      (await tx.select({ name: user.name }).from(user).where(eq(user.id, ctx.userId)).limit(1))[0]
        ?.name ||
      undefined;
    const notification = await recordNotifications(tx, {
      userIds: recipients,
      roomId,
      type: "month_closed",
      title: ctx.room?.name ?? "Tracker",
      details: { actor, month: yyyymm },
    });

    return {
      response: createResponse({ code: ApiResponseCode.Success }, updated),
      notification,
    };
  });

  await sendNotificationPush(outcome.notification);

  return outcome.response;
});
