import { and, eq, isNull } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { z } from "zod";
import { normalizeEmail, normalizePhone } from "../../../shared/utils/contact";
import { withDbTransaction } from "../../utils/db-transaction";

const bodySchema = z.object({
  token: z
    .string("Paste your invite code or link")
    .min(1, "Paste your invite code or link")
    .max(64, "This invite code is too long"),
  color: z
    .string("Pick a color")
    .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid color")
    .optional(),
});

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event);
  const body = await readValidatedBody(event, (value) => bodySchema.parse(value));

  const found = await findValidInvite(body.token);
  if (!found.ok) {
    return createResponse({ code: found.code, message: found.message });
  }
  const { link } = found;

  return withDbTransaction(async (tx) => {
    if (!(await lockActiveRoom(tx, link.roomId))) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Room not found" });
    }
    const existing = await tx.query.roomMemberships.findFirst({
      where: (m, { eq, and }) =>
        and(eq(m.roomId, link.roomId), eq(m.userId, session.user.id), eq(m.isActive, true)),
    });

    if (existing) {
      return createResponse(
        { code: ApiResponseCode.Success },
        { roomId: link.roomId, membershipId: existing.id, alreadyMember: true },
      );
    }

    const phone = session.user.phone ? normalizePhone(session.user.phone) : null;
    if (phone) {
      const candidates = await tx.query.roomMemberships.findMany({
        where: (member, { and, eq, isNull }) =>
          and(
            eq(member.roomId, link.roomId),
            eq(member.isActive, true),
            isNull(member.userId),
            eq(member.contactEmail, normalizeEmail(session.user.email)),
            eq(member.contactPhone, phone),
          ),
      });
      const [candidate] = candidates;
      if (candidate && candidates.length === 1) {
        const [claimed] = await tx
          .update(schema.roomMemberships)
          .set({ userId: session.user.id })
          .where(
            and(
              eq(schema.roomMemberships.id, candidate.id),
              eq(schema.roomMemberships.roomId, link.roomId),
              isNull(schema.roomMemberships.userId),
              eq(schema.roomMemberships.isActive, true),
              eq(schema.roomMemberships.contactEmail, normalizeEmail(session.user.email)),
              eq(schema.roomMemberships.contactPhone, phone),
            ),
          )
          .returning({ id: schema.roomMemberships.id });
        if (claimed) {
          await tx
            .update(schema.inviteLinks)
            .set({ usedAt: new Date(), usedByMembershipId: claimed.id })
            .where(eq(schema.inviteLinks.tokenHash, link.tokenHash));
          return createResponse(
            { code: ApiResponseCode.Success },
            { roomId: link.roomId, membershipId: claimed.id },
          );
        }
      }
    }

    const usedColors = await tx.query.roomMemberships.findMany({
      columns: { color: true },
      where: (m, { eq }) => eq(m.roomId, link.roomId),
    });

    const color =
      body.color ?? nextMemberColor(usedColors.map((c) => c.color).filter((c): c is string => !!c));

    const membershipId = newId();
    await tx.insert(schema.roomMemberships).values({
      id: membershipId,
      roomId: link.roomId,
      userId: session.user.id,
      role: "member",
      color,
      sharePercentBps: Math.floor(10_000 / Math.max(1, usedColors.length + 1)),
    });
    await tx
      .update(schema.inviteLinks)
      .set({ usedAt: new Date(), usedByMembershipId: membershipId })
      .where(eq(schema.inviteLinks.tokenHash, link.tokenHash));

    return createResponse({ code: ApiResponseCode.Success }, { roomId: link.roomId, membershipId });
  });
});
