import { and, eq, inArray } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { withDbTransaction } from "../../../utils/db-transaction";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const session = await requireUserSession(event);
  const userId = session.user.id;

  return withDbTransaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(schema.rooms)
      .where(eq(schema.rooms.id, roomId))
      .for("update");
    if (!room) {
      throw createError({ statusCode: 404, statusMessage: "Room not found" });
    }

    if (isRoomActive(room)) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Room is not deleted.",
      });
    }

    if (isPurgeEligible(room, new Date(), ROOM_PURGE_AFTER_DAYS)) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Restore window has expired.",
      });
    }

    const [owner] = await tx
      .select({ id: schema.roomMemberships.id, leftAt: schema.roomMemberships.leftAt })
      .from(schema.roomMemberships)
      .where(
        and(
          eq(schema.roomMemberships.roomId, roomId),
          eq(schema.roomMemberships.userId, userId),
          eq(schema.roomMemberships.role, "owner"),
        ),
      )
      .limit(1);

    if (
      !owner ||
      !wasArchivedByRoomDelete(owner, room.deletedAt, ROOM_DELETE_ARCHIVE_TOLERANCE_MS)
    ) {
      throw createError({ statusCode: 403, statusMessage: "Owner access required" });
    }

    const memberships = await tx
      .select({ id: schema.roomMemberships.id, leftAt: schema.roomMemberships.leftAt })
      .from(schema.roomMemberships)
      .where(eq(schema.roomMemberships.roomId, roomId));

    const cohortIds = memberships
      .filter((m) => wasArchivedByRoomDelete(m, room.deletedAt, ROOM_DELETE_ARCHIVE_TOLERANCE_MS))
      .map((m) => m.id);

    await tx
      .update(schema.roomMemberships)
      .set({ isActive: true, leftAt: null })
      .where(inArray(schema.roomMemberships.id, cohortIds));

    await tx
      .update(schema.rooms)
      .set({ deletedAt: null, deletedByUserId: null })
      .where(eq(schema.rooms.id, roomId));

    return createResponse({ code: ApiResponseCode.Success }, { restored: true });
  });
});
