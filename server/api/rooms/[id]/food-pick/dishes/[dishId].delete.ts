import { and, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  await requireRoomAdmin(event, roomId);

  const dishId = getRouterParam(event, "dishId");
  if (!dishId) {
    throw createError({ statusCode: 400, statusMessage: "Missing dishId" });
  }

  const [deleted] = await db
    .delete(schema.foodPickDishes)
    .where(and(eq(schema.foodPickDishes.id, dishId), eq(schema.foodPickDishes.roomId, roomId)))
    .returning({ id: schema.foodPickDishes.id });

  if (!deleted) {
    return createResponse({
      code: ApiResponseCode.NotFound,
      message: "Dish not found",
    });
  }

  broadcastFoodPickEvent(roomId, { type: "dishes-updated", dateKey: dayKey() });

  return createResponse({ code: ApiResponseCode.Success }, deleted);
});
