import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { withDbTransaction } from "./db-transaction";
import { recordNotifications, sendNotificationPush } from "./notifications";

type TemplateSplit = Pick<TemplateRef, "amountMinor" | "memberSnapshot" | "splitEqually">;

export function resolveTemplateSplit(
  current: TemplateSplit,
  updates: Partial<TemplateSplit>,
): TemplateSplit {
  return {
    amountMinor: updates.amountMinor ?? current.amountMinor,
    memberSnapshot: updates.memberSnapshot ?? current.memberSnapshot,
    splitEqually: updates.splitEqually ?? (updates.memberSnapshot ? false : current.splitEqually),
  };
}

export interface MaterializeOptions {
  roomId?: string;
  monthKey?: string;
}

export interface MaterializeResult {
  monthKey: string;
  roomId: string | null;
  draftsCreated: number;
  templatesProcessed: number;
  templatesSkipped: number;
}

export async function materializeRecurringDrafts(
  options: MaterializeOptions = {},
): Promise<MaterializeResult> {
  const key = options.monthKey ?? monthKey();
  const range = monthRange(key);
  const start = range.start.toDate();
  const end = range.end.toDate();

  const templateRows = await db
    .select({
      id: schema.recurringTemplates.id,
      roomId: schema.recurringTemplates.roomId,
      categoryId: schema.recurringTemplates.categoryId,
      currency: schema.recurringTemplates.currency,
      amountMinor: schema.recurringTemplates.amountMinor,
      paidByMembershipId: schema.recurringTemplates.paidByMembershipId,
      memberSnapshot: schema.recurringTemplates.memberSnapshot,
      splitEqually: schema.recurringTemplates.splitEqually,
      roomName: schema.rooms.name,
      roomCreatedByUserId: schema.rooms.createdByUserId,
    })
    .from(schema.recurringTemplates)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.recurringTemplates.categoryId))
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.recurringTemplates.roomId))
    .where(
      and(
        eq(schema.recurringTemplates.isActive, true),
        eq(schema.categories.recurringType, "recurring"),
        isRoomActiveCondition(),
        options.roomId ? eq(schema.recurringTemplates.roomId, options.roomId) : undefined,
      ),
    );

  const templatesProcessed = templateRows.length;
  if (templatesProcessed === 0) {
    return {
      monthKey: key,
      roomId: options.roomId ?? null,
      draftsCreated: 0,
      templatesProcessed: 0,
      templatesSkipped: 0,
    };
  }

  const roomIds = Array.from(new Set(templateRows.map((t) => t.roomId)));
  const memberRows = await db
    .select({
      id: schema.roomMemberships.id,
      userId: schema.roomMemberships.userId,
      roomId: schema.roomMemberships.roomId,
    })
    .from(schema.roomMemberships)
    .where(
      and(
        inArray(schema.roomMemberships.roomId, roomIds),
        eq(schema.roomMemberships.isActive, true),
      ),
    )
    .orderBy(schema.roomMemberships.joinedAt);

  const membersByRoom = new Map<string, Array<{ id: string; userId: string | null }>>();
  for (const row of memberRows) {
    const list = membersByRoom.get(row.roomId) ?? [];
    list.push({ id: row.id, userId: row.userId });
    membersByRoom.set(row.roomId, list);
  }

  const existingDraftRows = await db
    .select({ templateId: schema.entries.templateId, date: schema.entries.date })
    .from(schema.entries)
    .where(
      options.roomId
        ? and(
            gte(schema.entries.date, start),
            lt(schema.entries.date, end),
            eq(schema.entries.roomId, options.roomId),
          )
        : and(gte(schema.entries.date, start), lt(schema.entries.date, end)),
    );

  let draftsCreated = 0;
  let templatesSkipped = 0;
  const createdByRoom = new Map<string, { roomName: string; count: number }>();

  for (const t of templateRows) {
    const roomMembers = membersByRoom.get(t.roomId) ?? [];
    const oldestMember = roomMembers[0];
    if (!oldestMember) {
      templatesSkipped++;
      continue;
    }

    if (alreadyMaterialized(existingDraftRows, t.id, start, end)) {
      templatesSkipped++;
      continue;
    }

    const activeIds = new Set(roomMembers.map((m) => m.id));
    const payer =
      t.paidByMembershipId && activeIds.has(t.paidByMembershipId)
        ? roomMembers.find((m) => m.id === t.paidByMembershipId)
        : oldestMember;
    if (!payer) {
      templatesSkipped++;
      continue;
    }

    const templateInput: TemplateSnapshotInput = {
      id: t.id,
      categoryId: t.categoryId,
      currency: t.currency,
      amountMinor: Number(t.amountMinor),
      splitEqually: t.splitEqually,
      memberSnapshot: t.memberSnapshot ?? [],
    };

    const planned = planDraftForTemplate(templateInput, activeIds, {
      newEntryId: crypto.randomUUID(),
      roomId: t.roomId,
      createdByUserId: "_recurring_materialize",
      monthStart: start,
      paidByMembershipId: payer.id,
    });
    if (!planned) {
      templatesSkipped++;
      continue;
    }

    await withDbTransaction(async (tx) => {
      await tx.insert(schema.entries).values({
        ...planned.draft,
        createdByUserId: payer.userId ?? t.roomCreatedByUserId,
      });
      await tx.insert(schema.entryWeights).values(
        planned.weights.map((w) => ({
          entryId: planned.draft.id,
          membershipId: w.membershipId,
          weightBps: w.weightBps,
          shareMinor: w.shareMinor,
        })),
      );
    });
    draftsCreated++;
    const currentRoomCount = createdByRoom.get(t.roomId);
    createdByRoom.set(t.roomId, {
      roomName: t.roomName,
      count: (currentRoomCount?.count ?? 0) + 1,
    });
  }

  for (const [roomId, info] of createdByRoom) {
    const userIds = (membersByRoom.get(roomId) ?? []).flatMap((member) =>
      member.userId ? [member.userId] : [],
    );
    if (!userIds.length) {
      continue;
    }
    const notification = await withDbTransaction((tx) =>
      recordNotifications(tx, {
        userIds,
        roomId,
        type: "recurring_posted",
        title: info.roomName,
        details: { count: info.count, month: key },
      }),
    );
    await sendNotificationPush(notification);
  }

  return {
    monthKey: key,
    roomId: options.roomId ?? null,
    draftsCreated,
    templatesProcessed,
    templatesSkipped,
  };
}

export interface TemplateRef {
  id: string;
  roomId: string;
  currency: "USD" | "KHR";
  amountMinor: number;
  paidByMembershipId: string | null;
  memberSnapshot: Array<BillShare>;
  splitEqually: boolean;
}

export async function findCurrentMonthEntryForTemplate(
  roomId: string,
  templateId: string,
): Promise<{ id: string } | null> {
  const range = monthRange(monthKey());
  const row = await db.query.entries.findFirst({
    columns: { id: true },
    where: (e, { and, eq, gte, lt }) =>
      and(
        eq(e.roomId, roomId),
        eq(e.templateId, templateId),
        gte(e.date, range.start.toDate()),
        lt(e.date, range.end.toDate()),
      ),
  });
  return row ?? null;
}

export async function syncEntryToTemplate(
  entryId: string,
  template: TemplateRef,
): Promise<
  | {
      entry: NonNullable<Awaited<ReturnType<typeof db.query.entries.findFirst>>>;
      weights: Array<BillShare>;
    }
  | "cleared"
  | null
> {
  return withDbTransaction(async (tx) => {
    const current = await lockRoomEntry(tx, template.roomId, entryId);
    if (!current) {
      return null;
    }
    if (current.clearedAt) {
      return "cleared";
    }

    const activeMembers = await tx
      .select({ id: schema.roomMemberships.id })
      .from(schema.roomMemberships)
      .where(
        and(
          eq(schema.roomMemberships.roomId, template.roomId),
          eq(schema.roomMemberships.isActive, true),
        ),
      )
      .orderBy(schema.roomMemberships.joinedAt);
    const oldest = activeMembers[0];
    if (!oldest) {
      return null;
    }

    const activeIds = new Set(activeMembers.map((member) => member.id));
    const pruned = pruneSnapshot(template.memberSnapshot, activeIds, template.splitEqually);
    if (!pruned) {
      return null;
    }

    const payerId =
      template.paidByMembershipId && activeIds.has(template.paidByMembershipId)
        ? template.paidByMembershipId
        : oldest.id;

    const [entry] = await tx
      .update(schema.entries)
      .set({
        currency: template.currency,
        amountMinor: template.amountMinor,
        splitEqually: template.splitEqually,
        paidByMembershipId: payerId,
        updatedAt: new Date(),
      })
      .where(eq(schema.entries.id, entryId))
      .returning();

    if (!entry) {
      return null;
    }
    await replaceEntryWeights(entryId, pruned, tx);
    return { entry, weights: await findEntryWeights(entryId, tx) };
  });
}
