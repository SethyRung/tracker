import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { getPickedDishIdsInCycle } from "../../../../../shared/utils/food-pick";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  await requireRoomContext(event, roomId);

  const today = dayKey();

  const [dishes, allSpins] = await Promise.all([
    db
      .select({
        id: schema.foodPickDishes.id,
        name: schema.foodPickDishes.name,
        createdAt: schema.foodPickDishes.createdAt,
        updatedAt: schema.foodPickDishes.updatedAt,
      })
      .from(schema.foodPickDishes)
      .where(eq(schema.foodPickDishes.roomId, roomId))
      .orderBy(asc(schema.foodPickDishes.createdAt), asc(schema.foodPickDishes.id)),
    db
      .select({
        id: schema.foodPickSpins.id,
        dateKey: schema.foodPickSpins.dateKey,
        winningDishId: schema.foodPickSpins.winningDishId,
        winningDishName: schema.foodPickSpins.winningDishName,
        winningIndex: schema.foodPickSpins.winningIndex,
        dishesSnapshot: schema.foodPickSpins.dishesSnapshot,
        startedAt: schema.foodPickSpins.startedAt,
        durationMs: schema.foodPickSpins.durationMs,
      })
      .from(schema.foodPickSpins)
      .where(eq(schema.foodPickSpins.roomId, roomId))
      .orderBy(desc(schema.foodPickSpins.startedAt)),
  ]);

  const todaySpin = allSpins.find((spin) => spin.dateKey === today) ?? null;
  const recentWinningIds = allSpins
    .map((spin) => spin.winningDishId)
    .filter((id): id is string => Boolean(id));
  const pickedDishIds = Array.from(getPickedDishIdsInCycle(dishes, recentWinningIds));

  return createResponse(
    { code: ApiResponseCode.Success },
    {
      dateKey: today,
      serverTime: new Date().toISOString(),
      dishes,
      spin: todaySpin,
      pickedDishIds,
    },
  );
});
