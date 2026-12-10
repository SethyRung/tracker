import { schema } from "@nuxthub/db";
import { MAX_KHQR_IMAGE_BYTES } from "#shared/utils/khqr-image";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const { membership, userId } = await requireRoomContext(event, roomId);
  const membershipId = getMembershipId(event);
  if (membership.id !== membershipId) {
    throw createError({ statusCode: 403, statusMessage: "Only the owner can replace this KHQR" });
  }

  if (Number(getRequestHeader(event, "content-length")) > MAX_KHQR_IMAGE_BYTES) {
    return createResponse({ code: ApiResponseCode.InvalidRequest });
  }

  const stream: ReadableStream<Uint8Array> | undefined = getRequestWebStream(event);
  const reader = stream?.getReader();
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      size += value.byteLength;
      if (size <= MAX_KHQR_IMAGE_BYTES) {
        chunks.push(value);
      }
    }
  }
  if (size > MAX_KHQR_IMAGE_BYTES) {
    return createResponse({ code: ApiResponseCode.InvalidRequest });
  }

  const image = Buffer.concat(chunks, size);
  const contentType = getKhqrImageType(image);
  if (!contentType) {
    return createResponse({ code: ApiResponseCode.InvalidRequest });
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

    try {
      await tx
        .insert(schema.roomMemberKhqrs)
        .values({ membershipId, image, contentType })
        .onConflictDoUpdate({
          target: schema.roomMemberKhqrs.membershipId,
          set: { image, contentType },
        });
    } catch {
      // Drizzle query errors can include the private image bytes in their parameters.
      throw createError({ statusCode: 500, statusMessage: "Could not save KHQR" });
    }

    return createResponse({ code: ApiResponseCode.Success }, { ok: true });
  });
});
