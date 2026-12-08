import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const userId = session.user.id;

  const [rows, unreadRows] = await Promise.all([
    db
      .select({
        id: schema.notifications.id,
        roomId: schema.notifications.roomId,
        roomName: schema.rooms.name,
        type: schema.notifications.type,
        title: schema.notifications.title,
        body: schema.notifications.body,
        bodyKm: schema.notifications.bodyKm,
        url: schema.notifications.url,
        readAt: schema.notifications.readAt,
        createdAt: schema.notifications.createdAt,
      })
      .from(schema.notifications)
      .leftJoin(schema.rooms, eq(schema.rooms.id, schema.notifications.roomId))
      .where(eq(schema.notifications.userId, userId))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(50),
    db
      .select({ total: count() })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt))),
  ]);

  return createResponse(
    { code: ApiResponseCode.Success },
    {
      notifications: rows.map((row) => ({
        ...row,
        readAt: row.readAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      unreadCount: unreadRows[0]?.total ?? 0,
    },
  );
});
