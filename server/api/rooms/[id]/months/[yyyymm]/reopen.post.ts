import { and, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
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

  const existing = await db.query.monthSnapshots.findFirst({
    where: (s, { eq, and }) => and(eq(s.roomId, roomId), eq(s.yyyymm, yyyymm)),
  });
  if (!existing) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "Month is not closed.",
    });
  }

  const notification = await withDbTransaction(async (tx) => {
    const now = new Date();
    await tx
      .update(schema.monthSnapshots)
      .set({
        status: "open",
        closedAt: null,
        closedByUserId: null,
        updatedAt: now,
      })
      .where(
        and(eq(schema.monthSnapshots.roomId, roomId), eq(schema.monthSnapshots.yyyymm, yyyymm)),
      );

    const recipients = await findRoomNotificationRecipients(tx, roomId, ctx.userId);
    const actor =
      ctx.membership?.nickname ||
      (await tx.select({ name: user.name }).from(user).where(eq(user.id, ctx.userId)).limit(1))[0]
        ?.name ||
      undefined;

    return recordNotifications(tx, {
      userIds: recipients,
      roomId,
      type: "month_reopened",
      title: ctx.room?.name ?? "Tracker",
      details: { actor, month: yyyymm },
    });
  });

  await sendNotificationPush(notification);

  const snapshot = await db.query.monthSnapshots.findFirst({
    where: (s, { eq, and }) => and(eq(s.roomId, roomId), eq(s.yyyymm, yyyymm)),
  });
  return createResponse({ code: ApiResponseCode.Success }, snapshot);
});
