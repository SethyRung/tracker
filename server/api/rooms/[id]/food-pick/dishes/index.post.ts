import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const createDishSchema = z.object({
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
  const { userId } = await requireRoomAdmin(event, roomId);
  const body = await readValidatedBody(event, (value) => createDishSchema.parse(value));

  const existing = await db
    .select({ id: schema.foodPickDishes.id })
    .from(schema.foodPickDishes)
    .where(
      and(
        eq(schema.foodPickDishes.roomId, roomId),
        sql`lower(trim(${schema.foodPickDishes.name})) = ${body.name.toLowerCase()}`,
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "A dish with this name is already on the list.",
    });
  }

  const [dish] = await db
    .insert(schema.foodPickDishes)
    .values({
      id: newId(),
      roomId,
      name: body.name,
      createdByUserId: userId,
    })
    .returning({
      id: schema.foodPickDishes.id,
      name: schema.foodPickDishes.name,
      createdAt: schema.foodPickDishes.createdAt,
      updatedAt: schema.foodPickDishes.updatedAt,
    });

  if (!dish) {
    return createResponse({
      code: ApiResponseCode.InternalError,
      message: "Failed to add dish",
    });
  }

  broadcastFoodPickEvent(roomId, { type: "dishes-updated", dateKey: dayKey() });

  return createResponse({ code: ApiResponseCode.Success }, dish);
});
