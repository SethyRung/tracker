import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const bodySchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("one"), id: z.string().min(1) }),
  z.strictObject({ action: z.literal("all") }),
]);

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const parsed = bodySchema.safeParse(await readBody(event, { strict: true }));
  if (!parsed.success) {
    return createResponse({
      code: ApiResponseCode.ValidationError,
      message: "Invalid request body.",
    });
  }

  const now = new Date();
  const targetId = parsed.data.action === "one" ? parsed.data.id : undefined;

  await db
    .update(schema.notifications)
    .set({ readAt: now })
    .where(
      targetId
        ? and(
            eq(schema.notifications.userId, session.user.id),
            eq(schema.notifications.id, targetId),
            isNull(schema.notifications.readAt),
          )
        : and(
            eq(schema.notifications.userId, session.user.id),
            isNull(schema.notifications.readAt),
          ),
    );

  return createResponse({ code: ApiResponseCode.Success }, { updated: true });
});
