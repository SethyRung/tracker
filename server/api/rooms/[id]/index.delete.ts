import { and, eq } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { withDbTransaction } from "../../../utils/db-transaction";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const ctx = await requireRoomContext(event, roomId);

  return withDbTransaction(async (tx) => {
    if (!(await lockActiveRoom(tx, roomId))) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Room not found" });
    }

    const activeMembers = await tx.query.roomMemberships.findMany({
      columns: { id: true, role: true },
      where: (member, { and, eq }) => and(eq(member.roomId, roomId), eq(member.isActive, true)),
    });
    const owner = activeMembers.find((member) => member.id === ctx.membership.id);
    if (owner?.role !== "owner") {
      return createResponse({ code: ApiResponseCode.Forbidden, message: "Owner access required" });
    }
    if (!canDeleteRoom(activeMembers, owner.id)) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Remove the other members first.",
      });
    }

    const deletedAt = new Date();
    await tx
      .update(schema.rooms)
      .set({ deletedAt, deletedByUserId: ctx.userId })
      .where(eq(schema.rooms.id, roomId));
    await tx
      .update(schema.roomMemberships)
      .set({ isActive: false, leftAt: deletedAt })
      .where(
        and(eq(schema.roomMemberships.id, owner.id), eq(schema.roomMemberships.roomId, roomId)),
      );

    return createResponse({ code: ApiResponseCode.Success }, { deletedAt });
  });
});
