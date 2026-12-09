import { eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "#shared/types/notification";

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const [row] = await db
    .select({
      bills: schema.notificationPreferences.bills,
      requests: schema.notificationPreferences.requests,
      roomActivity: schema.notificationPreferences.roomActivity,
      foodPick: schema.notificationPreferences.foodPick,
    })
    .from(schema.notificationPreferences)
    .where(eq(schema.notificationPreferences.userId, session.user.id))
    .limit(1);

  return createResponse(
    { code: ApiResponseCode.Success },
    row ?? { ...DEFAULT_NOTIFICATION_PREFERENCES },
  );
});
