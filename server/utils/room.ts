import type { H3Event } from "h3";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import { withDbTransaction } from "./db-transaction";
import type { Transaction } from "./db-transaction";

export function newId(): string {
  return crypto.randomUUID();
}

export function isRoomActiveCondition() {
  return isNull(schema.rooms.deletedAt);
}

export async function lockActiveRoom(tx: Transaction, roomId: string) {
  const [room] = await tx
    .select({ id: schema.rooms.id })
    .from(schema.rooms)
    .where(and(eq(schema.rooms.id, roomId), isRoomActiveCondition()))
    .for("update");
  return room;
}

export async function requireRoomContext(event: H3Event, roomId: string) {
  const session = await requireUserSession(event);
  const userId = session.user.id;

  const rooms = await db
    .select()
    .from(schema.rooms)
    .where(and(eq(schema.rooms.id, roomId), isRoomActiveCondition()))
    .limit(1);
  const room = rooms[0];

  if (!room) {
    throw createError({ statusCode: 404, statusMessage: "Room not found" });
  }

  const memberships = await db
    .select()
    .from(schema.roomMemberships)
    .where(
      and(
        eq(schema.roomMemberships.roomId, roomId),
        eq(schema.roomMemberships.userId, userId),
        eq(schema.roomMemberships.isActive, true),
      ),
    )
    .limit(1);
  const membership = memberships[0];

  if (!membership) {
    throw createError({ statusCode: 403, statusMessage: "Not a member of this room" });
  }

  return {
    room,
    membership,
    role: membership.role,
    userId,
  };
}

export async function findActiveRoomMember(roomId: string, membershipId: string) {
  return db.query.roomMemberships.findFirst({
    columns: { id: true },
    where: (m, { eq, and }) =>
      and(eq(m.id, membershipId), eq(m.roomId, roomId), eq(m.isActive, true)),
  });
}

export async function requireRoomAdmin(event: H3Event, roomId: string) {
  const ctx = await requireRoomContext(event, roomId);
  if (!canAdministerRoom(ctx.role)) {
    throw createError({ statusCode: 403, statusMessage: "Admin access required" });
  }
  return ctx;
}

export async function departRoomMember(
  roomId: string,
  membershipId: string,
  actorMembershipId: string,
) {
  return withDbTransaction(async (tx) => {
    if (!(await lockActiveRoom(tx, roomId))) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Room not found" });
    }

    const active = await tx.query.roomMemberships.findMany({
      columns: { id: true, userId: true, role: true, joinedAt: true },
      where: (member, { and, eq }) => and(eq(member.roomId, roomId), eq(member.isActive, true)),
      orderBy: (member, { asc }) => [asc(member.joinedAt), asc(member.id)],
    });
    const departing = active.find((member) => member.id === membershipId);
    if (!departing) {
      return createResponse({ code: ApiResponseCode.NotFound, message: "Member not found" });
    }
    const actor = active.find((member) => member.id === actorMembershipId);
    if (!actor || (actor.id !== membershipId && !canManageRoomMember(actor.role, departing.role))) {
      return createResponse({
        code: ApiResponseCode.Forbidden,
        message: "You cannot remove this room membership.",
      });
    }
    let nextOwner = null;
    if (departing.role === "owner") {
      const remaining = active.filter((member) => member.id !== membershipId && member.userId);
      nextOwner =
        pickOldestMember(remaining.filter((member) => member.role === "admin")) ??
        pickOldestMember(remaining);
      if (!nextOwner) {
        return createResponse({
          code: ApiResponseCode.InvalidRequest,
          message: "Invite a roommate to join before the owner leaves.",
        });
      }
    }

    await tx
      .update(schema.roomMemberships)
      .set({
        isActive: false,
        leftAt: new Date(),
        ...(nextOwner && { role: "member" }),
      })
      .where(eq(schema.roomMemberships.id, membershipId));

    if (nextOwner) {
      await tx
        .update(schema.roomMemberships)
        .set({ role: "owner" })
        .where(eq(schema.roomMemberships.id, nextOwner.id));
    }

    return createResponse(
      { code: ApiResponseCode.Success },
      {
        ok: true,
        promotedMembershipId: nextOwner?.id ?? null,
      },
    );
  });
}
