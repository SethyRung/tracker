import { and, eq } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { z } from "zod";
import { normalizeEmail, normalizePhone } from "../../../../../../shared/utils/contact";
import { withDbTransaction } from "../../../../../utils/db-transaction";
import { recordNotifications, sendNotificationPush } from "../../../../../utils/notifications";

const updateMemberSchema = z.object({
  role: z.enum(["admin", "member"]).optional(),
  contactEmail: z.string().trim().email().nullable().optional(),
  contactPhone: z
    .string()
    .refine((value) => !!normalizePhone(value), "Use an international phone number")
    .nullable()
    .optional(),
  nickname: z
    .string("Enter a nickname or leave it blank")
    .max(80, "Nickname must be at most 80 characters")
    .nullable()
    .optional(),
  avatarUrl: z
    .string("Enter a valid avatar URL")
    .url("Enter a valid avatar URL")
    .nullable()
    .optional(),
  color: z
    .string("Pick a color")
    .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid color")
    .nullable()
    .optional(),
  sharePercentBps: z
    .number("Enter a valid share percentage")
    .int("Use at most two decimal places for shares")
    .min(0, "Shares cannot be negative")
    .max(10_000, "A share cannot exceed 100%")
    .optional(),
});

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const mid = getMembershipId(event);

  const ctx = await requireRoomContext(event, roomId);
  const body = await readValidatedBody(event, (value) => updateMemberSchema.parse(value));

  const outcome = await withDbTransaction(async (tx) => {
    if (!(await lockActiveRoom(tx, roomId))) {
      return {
        response: createResponse({ code: ApiResponseCode.NotFound, message: "Room not found" }),
        notification: undefined,
      };
    }
    const activeMember = (id: string) =>
      tx.query.roomMemberships.findFirst({
        where: (member, { and, eq }) =>
          and(eq(member.id, id), eq(member.roomId, roomId), eq(member.isActive, true)),
      });
    const target = await activeMember(mid);
    if (!target) {
      return {
        response: createResponse({ code: ApiResponseCode.NotFound, message: "Member not found" }),
        notification: undefined,
      };
    }
    const isSelf = ctx.membership.id === mid;
    const actor = isSelf ? target : await activeMember(ctx.membership.id);
    if (!actor || (!isSelf && !canManageRoomMember(actor.role, target.role))) {
      return {
        response: createResponse({
          code: ApiResponseCode.Forbidden,
          message: "Cannot update this room member.",
        }),
        notification: undefined,
      };
    }
    if (body.role !== undefined && (actor.role !== "owner" || isSelf || !target.userId)) {
      return {
        response: createResponse({
          code: ApiResponseCode.Forbidden,
          message: "Only the owner can change another joined roommate’s role.",
        }),
        notification: undefined,
      };
    }
    if (body.contactEmail !== undefined || body.contactPhone !== undefined) {
      if (!canAdministerRoom(actor.role) || target.userId) {
        return {
          response: createResponse({
            code: ApiResponseCode.Forbidden,
            message: "Only admins can edit placeholder contact details",
          }),
          notification: undefined,
        };
      }
    }
    if (!target.userId && body.nickname !== undefined && !body.nickname?.trim()) {
      return {
        response: createResponse({
          code: ApiResponseCode.InvalidRequest,
          message: "Name is required",
        }),
        notification: undefined,
      };
    }

    const updates: Partial<typeof schema.roomMemberships.$inferInsert> = {};
    if (body.role !== undefined) {
      updates.role = body.role;
    }
    if (body.nickname !== undefined) {
      updates.nickname = body.nickname;
    }
    if (body.avatarUrl !== undefined) {
      updates.avatarUrl = body.avatarUrl;
    }
    if (body.color !== undefined) {
      updates.color = body.color;
    }
    if (body.sharePercentBps !== undefined) {
      updates.sharePercentBps = body.sharePercentBps;
    }
    if (body.contactEmail !== undefined) {
      updates.contactEmail = body.contactEmail ? normalizeEmail(body.contactEmail) : null;
    }
    if (body.contactPhone !== undefined) {
      updates.contactPhone = body.contactPhone ? normalizePhone(body.contactPhone) : null;
    }

    if (Object.keys(updates).length > 0) {
      await tx
        .update(schema.roomMemberships)
        .set(updates)
        .where(and(eq(schema.roomMemberships.id, mid), eq(schema.roomMemberships.roomId, roomId)));
    }

    const notification =
      body.role !== undefined && body.role !== target.role && target.userId
        ? await recordNotifications(tx, {
            userIds: [target.userId],
            roomId,
            type: "role_changed",
            title: ctx.room.name,
            details: { role: body.role },
          })
        : undefined;

    const member = await tx.query.roomMemberships.findFirst({
      where: (m, { eq }) => eq(m.id, mid),
    });
    return {
      response: createResponse({ code: ApiResponseCode.Success }, member),
      notification,
    };
  });

  await sendNotificationPush(outcome.notification);

  return outcome.response;
});
