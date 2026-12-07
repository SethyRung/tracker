import { consola } from "consola/basic";
import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { z } from "zod";
import { isValidAmountSplit } from "../../../../../../shared/utils/recurring";
import { resolveTemplateSplit } from "../../../../../utils/recurring";

const memberSnapshotSchema = z
  .array(
    z.object(
      {
        membershipId: z.string("Pick a roommate").min(1, "Pick a roommate"),
        weightBps: z
          .number("Enter a valid share percentage")
          .int("Use at most two decimal places for shares")
          .min(0, "Shares cannot be negative")
          .max(BPS_TOTAL, "A share cannot exceed 100%"),
        shareMinor: z.number().int().nonnegative().optional(),
      },
      "Pick a valid roommate",
    ),
    "Pick at least one roommate",
  )
  .min(1, "Pick at least one roommate")
  .superRefine((entries, ctx) => {
    const total = entries.reduce((s, e) => s + e.weightBps, 0);
    if (Math.abs(total - BPS_TOTAL) > 0.0001) {
      ctx.addIssue({
        code: "custom",
        message: "Shares must total 100%",
        params: { code: "sum_mismatch", total, expected: BPS_TOTAL },
      });
    }
    const ids = new Set<string>();
    for (const [i, e] of entries.entries()) {
      if (ids.has(e.membershipId)) {
        ctx.addIssue({
          code: "custom",
          message: "Each roommate can only be included once",
          path: [i, "membershipId"],
        });
      }
      ids.add(e.membershipId);
    }
  });

const templateFields = z.object({
  currency: z.enum(["USD", "KHR"], "Choose USD or KHR"),
  amountMinor: z
    .number("Enter a valid amount")
    .int("Enter a valid amount")
    .nonnegative("Amount cannot be negative"),
  dayOfMonth: z
    .number("Pick a day of the month")
    .int("Choose a whole-number day")
    .min(1, "Choose a day from 1 to 31")
    .max(31, "Choose a day from 1 to 31")
    .default(1),
  isActive: z.boolean("Choose whether this recurring bill is active").default(true),
  paidByMembershipId: z.string("Pick who pays").min(1, "Pick who pays").nullish(),
  memberSnapshot: memberSnapshotSchema,
  splitEqually: z.boolean().optional(),
});

const updateCategorySchema = z.object({
  name: z
    .string("Name is required")
    .max(40, "Category name must be at most 40 characters")
    .transform((s) => s.trim())
    .refine((s) => s.length > 0, { message: "Name is required" })
    .optional(),
  sortOrder: z
    .number("Enter a valid sort order")
    .int("Sort order must be a whole number")
    .min(0, "Sort order cannot be negative")
    .optional(),
  recurringType: z.enum(["unlimited", "once", "recurring"], "Choose a posting rule").optional(),
  currency: z.enum(["USD", "KHR"], "Choose USD or KHR").optional(),
  amountMinor: z
    .number("Enter a valid amount")
    .int("Enter a valid amount")
    .nonnegative("Amount cannot be negative")
    .optional(),
  dayOfMonth: z
    .number("Pick a day of the month")
    .int("Choose a whole-number day")
    .min(1, "Choose a day from 1 to 31")
    .max(31, "Choose a day from 1 to 31")
    .optional(),
  isActive: z.boolean("Choose whether this recurring bill is active").optional(),
  paidByMembershipId: z.string("Pick who pays").min(1, "Pick who pays").nullish(),
  memberSnapshot: memberSnapshotSchema.optional(),
  splitEqually: z.boolean().optional(),
  syncCurrentEntry: z.boolean("Choose whether to update this month’s bill").optional(),
});

function normalizeCategoryName(name: string): string {
  return name.trim().toLowerCase();
}

function hasTemplateFields(body: z.output<typeof updateCategorySchema>): boolean {
  return (
    body.currency !== undefined ||
    body.amountMinor !== undefined ||
    body.dayOfMonth !== undefined ||
    body.isActive !== undefined ||
    body.paidByMembershipId !== undefined ||
    body.memberSnapshot !== undefined ||
    body.splitEqually !== undefined
  );
}

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const cid = getCategoryId(event);

  await requireRoomAdmin(event, roomId);
  const body = await readValidatedBody(event, (value) => updateCategorySchema.parse(value));

  const category = await db.query.categories.findFirst({
    where: (c, { and, eq }) => and(eq(c.id, cid), eq(c.roomId, roomId)),
  });
  if (!category) {
    return createResponse({
      code: ApiResponseCode.NotFound,
      message: "Category not found",
    });
  }

  if (body.name !== undefined) {
    const normalized = normalizeCategoryName(body.name);
    const existing = await db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(
        and(
          eq(schema.categories.roomId, roomId),
          ne(schema.categories.id, cid),
          sql`lower(trim(${schema.categories.name})) = ${normalized}`,
        ),
      )
      .limit(1);
    if (existing.length > 0) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "A category with this name already exists in this room.",
      });
    }
  }

  const nextType = body.recurringType ?? category.recurringType;
  const existingTemplate = await db.query.recurringTemplates.findFirst({
    where: (t, { and, eq }) => and(eq(t.categoryId, cid), eq(t.roomId, roomId)),
  });

  let createTemplate: z.output<typeof templateFields> | null = null;
  let templateUpdates: Partial<typeof schema.recurringTemplates.$inferInsert> | null = null;

  if (nextType === "recurring") {
    if (!existingTemplate) {
      const parsed = templateFields.safeParse(body);
      if (!parsed.success) {
        return createResponse({
          code: ApiResponseCode.InvalidRequest,
          message: parsed.error.issues[0]?.message ?? "Recurring categories need a template.",
        });
      }
      createTemplate = parsed.data;
      if (
        !isValidAmountSplit(
          createTemplate.memberSnapshot,
          createTemplate.amountMinor,
          createTemplate.splitEqually,
        )
      ) {
        return createResponse({
          code: ApiResponseCode.InvalidRequest,
          message: "Shares must add up to the bill total.",
        });
      }
    } else if (hasTemplateFields(body)) {
      templateUpdates = { updatedAt: new Date() };
      if (body.currency !== undefined) {
        templateUpdates.currency = body.currency;
      }
      if (body.dayOfMonth !== undefined) {
        templateUpdates.dayOfMonth = body.dayOfMonth;
      }
      if (body.isActive !== undefined) {
        templateUpdates.isActive = body.isActive;
      }
      if (body.paidByMembershipId !== undefined) {
        templateUpdates.paidByMembershipId = body.paidByMembershipId ?? null;
      }
      if (
        body.amountMinor !== undefined ||
        body.memberSnapshot ||
        body.splitEqually !== undefined
      ) {
        const split = resolveTemplateSplit(existingTemplate, body);
        if (!isValidAmountSplit(split.memberSnapshot, split.amountMinor, split.splitEqually)) {
          return createResponse({
            code: ApiResponseCode.InvalidRequest,
            message: "Shares must add up to the bill total.",
          });
        }
        Object.assign(templateUpdates, split);
      }
    }
  }

  const paidBy = createTemplate?.paidByMembershipId ?? body.paidByMembershipId;
  if (paidBy && (createTemplate || body.paidByMembershipId !== undefined)) {
    if (!(await findActiveRoomMember(roomId, paidBy))) {
      return createResponse({
        code: ApiResponseCode.InvalidRequest,
        message: "Payer must be an active member of this room.",
      });
    }
  }

  const updates: Partial<typeof schema.categories.$inferInsert> = {};
  if (body.name !== undefined) {
    updates.name = body.name.trim();
  }
  if (body.sortOrder !== undefined) {
    updates.sortOrder = body.sortOrder;
  }
  if (body.recurringType !== undefined) {
    updates.recurringType = body.recurringType;
  }

  if (Object.keys(updates).length > 0) {
    await db
      .update(schema.categories)
      .set(updates)
      .where(and(eq(schema.categories.id, cid), eq(schema.categories.roomId, roomId)));
  }

  if (createTemplate) {
    await db.insert(schema.recurringTemplates).values({
      id: newId(),
      roomId,
      categoryId: cid,
      currency: createTemplate.currency,
      amountMinor: createTemplate.amountMinor,
      dayOfMonth: createTemplate.dayOfMonth,
      isActive: createTemplate.isActive,
      paidByMembershipId: createTemplate.paidByMembershipId ?? null,
      memberSnapshot: createTemplate.memberSnapshot,
      splitEqually: createTemplate.splitEqually,
    });
  } else if (templateUpdates && existingTemplate) {
    await db
      .update(schema.recurringTemplates)
      .set(templateUpdates)
      .where(
        and(
          eq(schema.recurringTemplates.id, existingTemplate.id),
          eq(schema.recurringTemplates.roomId, roomId),
        ),
      );
  }

  const updated = await db.query.categories.findFirst({
    where: (c, { and, eq }) => and(eq(c.id, cid), eq(c.roomId, roomId)),
  });
  if (!updated) {
    return createResponse({
      code: ApiResponseCode.InternalError,
      message: "Failed to update category",
    });
  }

  const template =
    nextType === "recurring"
      ? await db.query.recurringTemplates.findFirst({
          where: (t, { and, eq }) => and(eq(t.categoryId, cid), eq(t.roomId, roomId)),
        })
      : null;

  if (template?.isActive) {
    try {
      await materializeRecurringDrafts({ roomId, monthKey: monthKey() });
    } catch (error) {
      consola.error("[categories.patch] immediate materialization failed", error);
    }
  }

  if (template && body.syncCurrentEntry) {
    const closed = await closedMonthResponse(roomId, monthKey());
    if (closed) {
      return closed;
    }
    const current = await findCurrentMonthEntryForTemplate(roomId, template.id);
    if (current && (await syncEntryToTemplate(current.id, template)) === "cleared") {
      return createResponse(
        { code: ApiResponseCode.Success },
        { category: updated, currentEntryCleared: true },
      );
    }
  }

  return createResponse({ code: ApiResponseCode.Success }, { category: updated });
});
