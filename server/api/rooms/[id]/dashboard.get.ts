import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { user } from "#auth/schema";
import { z } from "zod";

const querySchema = z.object({
  status: z.enum(["draft", "published"], "Choose draft or published").optional(),
  month: z
    .string("Choose a valid month")
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month in YYYY-MM format")
    .optional(),
  categoryId: z.string("Pick a valid category").optional(),
});

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);

  await requireRoomContext(event, roomId);
  const query = await getValidatedQuery(event, (value) => querySchema.parse(value));
  const range = query.month ? monthRange(query.month) : null;
  const start = range?.start.toDate();
  const end = range?.end.toDate();

  const [entryRows, memberRows, categoryRows] = await Promise.all([
    db.query.entries.findMany({
      where: (e, { eq, and, gte, lt }) =>
        and(
          eq(e.roomId, roomId),
          query.status ? eq(e.status, query.status) : undefined,
          query.categoryId ? eq(e.categoryId, query.categoryId) : undefined,
          start ? gte(e.date, start) : undefined,
          end ? lt(e.date, end) : undefined,
        ),
      orderBy: (e, { asc }) => [asc(e.date), asc(e.createdAt)],
    }),
    db
      .select({ membership: schema.roomMemberships, userName: user.name })
      .from(schema.roomMemberships)
      .leftJoin(user, eq(user.id, schema.roomMemberships.userId))
      .where(
        and(eq(schema.roomMemberships.roomId, roomId), eq(schema.roomMemberships.isActive, true)),
      )
      .orderBy(asc(schema.roomMemberships.joinedAt)),
    db.query.categories.findMany({
      where: (c, { eq }) => eq(c.roomId, roomId),
    }),
  ]);

  const weightRows = entryRows.length
    ? await db.query.entryWeights.findMany({
        where: (w, { inArray }) =>
          inArray(
            w.entryId,
            entryRows.map((e) => e.id),
          ),
      })
    : [];

  const weightsByEntry = new Map<string, typeof weightRows>();
  for (const w of weightRows) {
    const weights = weightsByEntry.get(w.entryId);
    if (weights) {
      weights.push(w);
    } else {
      weightsByEntry.set(w.entryId, [w]);
    }
  }

  const entriesData = entryRows.map((e) => ({
    ...e,
    weights: weightsByEntry.get(e.id) ?? [],
  }));

  const members = memberRows.map(({ membership, userName }) => ({
    ...membership,
    userName: userName ?? "",
  }));

  return createResponse(
    { code: ApiResponseCode.Success },
    { entries: entriesData, members, categories: categoryRows },
  );
});
