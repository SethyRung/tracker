import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const updateDishSchema = z.object({
  name: z
    .string("Dish name is required")
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, { message: "Dish name is required" })
    .refine((value) => value.length <= 60, {
      message: "Dish name must be at most 60 characters",
    }),
});

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  await requireRoomAdmin(event, roomId);

  const dishId = getRouterParam(event, "dishId");
  if (!dishId) {
    throw createError({ statusCode: 400, statusMessage: "Missing dishId" });
  }

  const body = await readValidatedBody(event, (value) => updateDishSchema.parse(value));

  const duplicate = await db
    .select({ id: schema.foodPickDishes.id })
    .from(schema.foodPickDishes)
    .where(
      and(
        eq(schema.foodPickDishes.roomId, roomId),
        ne(schema.foodPickDishes.id, dishId),
        sql`lower(trim(${schema.foodPickDishes.name})) = ${body.name.toLowerCase()}`,
      ),
    )
    .limit(1);

  if (duplicate.length > 0) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "A dish with this name is already on the list.",
    });
  }

  const [dish] = await db
    .update(schema.foodPickDishes)
    .set({
      name: body.name,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.foodPickDishes.id, dishId), eq(schema.foodPickDishes.roomId, roomId)))
    .returning({
      id: schema.foodPickDishes.id,
      name: schema.foodPickDishes.name,
      createdAt: schema.foodPickDishes.createdAt,
      updatedAt: schema.foodPickDishes.updatedAt,
    });

  if (!dish) {
    return createResponse({
      code: ApiResponseCode.NotFound,
      message: "Dish not found",
    });
  }

  broadcastFoodPickEvent(roomId, { type: "dishes-updated", dateKey: dayKey() });

  return createResponse({ code: ApiResponseCode.Success }, dish);
});
