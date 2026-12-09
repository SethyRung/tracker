import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const bodySchema = z.strictObject({
  bills: z.boolean().optional(),
  requests: z.boolean().optional(),
  roomActivity: z.boolean().optional(),
  foodPick: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const parsed = bodySchema.safeParse(await readBody(event, { strict: true }));
  if (!parsed.success) {
    return createResponse({
      code: ApiResponseCode.ValidationError,
      message: "Invalid notification preferences.",
    });
  }

  const now = new Date();
  const updates: Partial<typeof schema.notificationPreferences.$inferInsert> = {
    updatedAt: now,
  };
  if (parsed.data.bills !== undefined) {
    updates.bills = parsed.data.bills;
  }
  if (parsed.data.requests !== undefined) {
    updates.requests = parsed.data.requests;
  }
  if (parsed.data.roomActivity !== undefined) {
    updates.roomActivity = parsed.data.roomActivity;
  }
  if (parsed.data.foodPick !== undefined) {
    updates.foodPick = parsed.data.foodPick;
  }

  const [saved] = await db
    .insert(schema.notificationPreferences)
    .values({
      userId: session.user.id,
      ...parsed.data,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.notificationPreferences.userId,
      set: updates,
    })
    .returning({
      bills: schema.notificationPreferences.bills,
      requests: schema.notificationPreferences.requests,
      roomActivity: schema.notificationPreferences.roomActivity,
      foodPick: schema.notificationPreferences.foodPick,
    });

  return createResponse({ code: ApiResponseCode.Success }, saved);
});
