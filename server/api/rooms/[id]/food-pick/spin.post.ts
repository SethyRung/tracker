import { randomInt } from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import {
  FOOD_PICK_SPIN_DURATION_MS,
  getEligibleDishes,
  getPickedDishIdsInCycle,
} from "../../../../../shared/utils/food-pick";
import { withDbTransaction } from "../../../../utils/db-transaction";
import {
  findRoomNotificationRecipients,
  recordNotifications,
  sendNotificationPush,
} from "../../../../utils/notifications";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const { userId, room } = await requireRoomAdmin(event, roomId);

  const today = dayKey();

  const [dishes, pastSpins] = await Promise.all([
    db
      .select({
        id: schema.foodPickDishes.id,
        name: schema.foodPickDishes.name,
      })
      .from(schema.foodPickDishes)
      .where(eq(schema.foodPickDishes.roomId, roomId))
      .orderBy(asc(schema.foodPickDishes.createdAt), asc(schema.foodPickDishes.id)),
    db
      .select({
        winningDishId: schema.foodPickSpins.winningDishId,
      })
      .from(schema.foodPickSpins)
      .where(eq(schema.foodPickSpins.roomId, roomId))
      .orderBy(desc(schema.foodPickSpins.startedAt)),
  ]);

  if (dishes.length === 0) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "Add at least one dish before spinning.",
    });
  }

  const recentWinningIds = pastSpins
    .map((spin) => spin.winningDishId)
    .filter((id): id is string => Boolean(id));
  const pickedDishIds = getPickedDishIdsInCycle(dishes, recentWinningIds);
  const eligibleDishes = getEligibleDishes(dishes, pickedDishIds);
  if (!eligibleDishes.length) {
    return createResponse({
      code: ApiResponseCode.InvalidRequest,
      message: "No dishes are eligible to spin.",
    });
  }
  const winningDish = eligibleDishes[randomInt(eligibleDishes.length)];
  if (!winningDish) {
    throw new Error("Selected dish missing from the eligible list");
  }
  const dishesSnapshot = dishes.map((dish) => ({ ...dish, disabled: pickedDishIds.has(dish.id) }));
  const winningIndex = dishesSnapshot.findIndex((dish) => dish.id === winningDish.id);
  const startedAt = new Date();
  const spinId = newId();

  const [spin] = await db
    .insert(schema.foodPickSpins)
    .values({
      id: spinId,
      roomId,
      dateKey: today,
      winningDishId: winningDish.id,
      winningDishName: winningDish.name,
      winningIndex,
      dishesSnapshot,
      startedAt,
      durationMs: FOOD_PICK_SPIN_DURATION_MS,
      spunByUserId: userId,
    })
    .returning({
      id: schema.foodPickSpins.id,
      dateKey: schema.foodPickSpins.dateKey,
      winningDishId: schema.foodPickSpins.winningDishId,
      winningDishName: schema.foodPickSpins.winningDishName,
      winningIndex: schema.foodPickSpins.winningIndex,
      dishesSnapshot: schema.foodPickSpins.dishesSnapshot,
      startedAt: schema.foodPickSpins.startedAt,
      durationMs: schema.foodPickSpins.durationMs,
    });

  broadcastFoodPickEvent(roomId, { type: "spin-started", dateKey: today });

  const notification = await withDbTransaction(async (tx) => {
    const recipients = await findRoomNotificationRecipients(tx, roomId, userId);
    return recordNotifications(tx, {
      userIds: recipients,
      roomId,
      type: "food_pick_spun",
      title: room.name,
      details: { dish: winningDish.name },
    });
  });
  await sendNotificationPush(notification);

  return createResponse(
    { code: ApiResponseCode.Success },
    {
      dateKey: today,
      serverTime: new Date().toISOString(),
      spin: spin ?? null,
      created: true,
    },
  );
});
