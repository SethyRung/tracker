import { consola } from "consola/basic";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";

const bodySchema = z.object({
  name: z
    .string("Give your room a name")
    .trim()
    .min(1, "Give your room a name")
    .max(80, "Room name must be at most 80 characters"),
  usdEnabled: z.boolean("Choose whether to enable USD").default(true),
  khrEnabled: z.boolean("Choose whether to enable KHR").default(true),
});

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const body = await readValidatedBody(event, (value) => bodySchema.parse(value));

  const roomId = newId();
  const membershipId = newId();
  const rentCategoryId = newId();
  const categoryRows = [
    { id: rentCategoryId, name: "Rent", sortOrder: 0, recurringType: "recurring" as const },
    { id: newId(), name: "Utilities", sortOrder: 1, recurringType: "once" as const },
    { id: newId(), name: "Food", sortOrder: 2, recurringType: "unlimited" as const },
    { id: newId(), name: "Supplies", sortOrder: 3, recurringType: "unlimited" as const },
  ];

  await db.insert(schema.rooms).values({
    id: roomId,
    name: body.name,
    createdByUserId: session.user.id,
    usdEnabled: body.usdEnabled,
    khrEnabled: body.khrEnabled,
  });

  await Promise.all([
    db.insert(schema.roomMemberships).values({
      id: membershipId,
      roomId,
      userId: session.user.id,
      role: "admin",
      sharePercentBps: 10_000,
    }),
    ...categoryRows.map((cat) =>
      db.insert(schema.categories).values({
        id: cat.id,
        roomId,
        name: cat.name,
        sortOrder: cat.sortOrder,
        recurringType: cat.recurringType,
      }),
    ),
  ]);

  // Seed the Rent recurring template: attendees = every active member split
  // equally, amount left at 0 for the user to fill in. Active so it behaves
  // like a user-created recurring category (materializes the current month).
  const members = await db
    .select({ id: schema.roomMemberships.id })
    .from(schema.roomMemberships)
    .where(
      and(eq(schema.roomMemberships.roomId, roomId), eq(schema.roomMemberships.isActive, true)),
    )
    .orderBy(schema.roomMemberships.joinedAt);

  const memberSnapshot = equalSplitSnapshot(members.map((m) => m.id));
  const rentCurrency = body.usdEnabled ? "USD" : "KHR";

  if (memberSnapshot.length > 0) {
    await db.insert(schema.recurringTemplates).values({
      id: newId(),
      roomId,
      categoryId: rentCategoryId,
      currency: rentCurrency,
      amountMinor: 0,
      dayOfMonth: 1,
      isActive: true,
      paidByMembershipId: membershipId,
      memberSnapshot,
      splitEqually: true,
    });

    try {
      await materializeRecurringDrafts({ roomId, monthKey: monthKey() });
    } catch (error) {
      consola.error("[rooms.post] recurring materialization failed", error);
    }
  }

  const room = await db.query.rooms.findFirst({
    where: (r, { and, eq }) => and(eq(r.id, roomId), isRoomActiveCondition()),
  });

  if (!room) {
    return createResponse({
      code: ApiResponseCode.InternalError,
      message: "Failed to create room",
    });
  }

  return createResponse({ code: ApiResponseCode.Success }, room);
});
