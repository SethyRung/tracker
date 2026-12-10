import { eq } from "drizzle-orm";
import { schema } from "@nuxthub/db";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const { membership, userId } = await requireRoomContext(event, roomId);
  const membershipId = getMembershipId(event);
  if (membership.id !== membershipId) {
    throw createError({ statusCode: 403, statusMessage: "Only the owner can remove this KHQR" });
  }

  return withDbTransaction(async (tx) => {
    if (!(await lockActiveRoom(tx, roomId))) {
      throw createError({ statusCode: 404, statusMessage: "Room not found" });
    }
    const activeMember = await tx.query.roomMemberships.findFirst({
      columns: { id: true },
      where: (member, { and, eq }) =>
        and(
          eq(member.id, membershipId),
          eq(member.roomId, roomId),
          eq(member.userId, userId),
          eq(member.isActive, true),
        ),
    });
    if (!activeMember) {
      throw createError({ statusCode: 403, statusMessage: "Not a member of this room" });
    }

    await tx
      .delete(schema.roomMemberKhqrs)
      .where(eq(schema.roomMemberKhqrs.membershipId, membershipId));

    return createResponse({ code: ApiResponseCode.Success }, { ok: true });
  });
});
