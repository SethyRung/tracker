import { and, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const roomId = getRoomId(event);
  await requireRoomContext(event, roomId);

  const member = schema.roomMemberships;
  const khqr = schema.roomMemberKhqrs;
  const [result] = await db
    .select({ image: khqr.image, contentType: khqr.contentType })
    .from(member)
    .leftJoin(khqr, eq(khqr.membershipId, member.id))
    .where(
      and(
        eq(member.id, getMembershipId(event)),
        eq(member.roomId, roomId),
        eq(member.isActive, true),
        isNotNull(member.userId),
      ),
    );
  if (!result) {
    throw createError({ statusCode: 404, statusMessage: "Roommate not found" });
  }
  if (!result.image || !result.contentType) {
    return sendNoContent(event);
  }

  setResponseHeader(event, "Content-Type", result.contentType);
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  return result.image;
});
