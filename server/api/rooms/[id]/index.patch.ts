import { eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const bodySchema = z.object({
  name: z
    .string("Name is required")
    .trim()
    .min(1, "Name is required")
    .max(80, "Name must be at most 80 characters")
    .optional(),
  usdEnabled: z.boolean("Choose whether to enable USD").optional(),
  khrEnabled: z.boolean("Choose whether to enable KHR").optional(),
});

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);

  await requireRoomAdmin(event, roomId);
  const body = await readValidatedBody(event, (value) => bodySchema.parse(value));

  if (body.usdEnabled === false && body.khrEnabled === false) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "Pick at least one currency.",
    });
  }

  const updates: Partial<typeof schema.rooms.$inferInsert> = {};
  if (body.name !== undefined) {
    updates.name = body.name;
  }
  if (body.usdEnabled !== undefined) {
    updates.usdEnabled = body.usdEnabled;
  }
  if (body.khrEnabled !== undefined) {
    updates.khrEnabled = body.khrEnabled;
  }

  if (Object.keys(updates).length > 0) {
    await db.update(schema.rooms).set(updates).where(eq(schema.rooms.id, roomId));
  }

  const room = await db.query.rooms.findFirst({
    where: (r, { and, eq }) => and(eq(r.id, roomId), isRoomActiveCondition()),
  });

  if (!room) {
    return createResponse({
      code: ApiResponseCode.InternalError,
      message: "Failed to update room",
    });
  }

  return createResponse({ code: ApiResponseCode.Success }, room);
});
