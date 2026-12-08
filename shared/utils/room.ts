import type { RoomRole } from "../types/room";

export function isRoomActive(room: { deletedAt: Date | null }): boolean {
  return room.deletedAt === null;
}

export function canAdministerRoom(role: RoomRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function canManageRoomMember(actor: RoomRole, target: RoomRole): boolean {
  return target !== "owner" && (actor === "owner" || (actor === "admin" && target === "member"));
}

export function canDeleteRoom(
  activeMembers: ReadonlyArray<{ id: string }>,
  callerMembershipId: string,
): boolean {
  return activeMembers.length === 1 && activeMembers[0]?.id === callerMembershipId;
}

export const ROOM_DELETE_ARCHIVE_TOLERANCE_MS = 2000;
export const ROOM_PURGE_AFTER_DAYS = 30;

export function wasArchivedByRoomDelete(
  membership: { leftAt: Date | null },
  roomDeletedAt: Date | null,
  toleranceMs: number,
): boolean {
  if (membership.leftAt === null || roomDeletedAt === null) {
    return false;
  }
  return Math.abs(membership.leftAt.getTime() - roomDeletedAt.getTime()) <= toleranceMs;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isPurgeEligible(
  room: { deletedAt: Date | null },
  now: Date,
  days: number,
): boolean {
  if (room.deletedAt === null) {
    return false;
  }
  return now.getTime() - room.deletedAt.getTime() > days * MS_PER_DAY;
}

export interface ActiveMember {
  id: string;
  joinedAt: Date;
}

export function pickOldestMember(members: ReadonlyArray<ActiveMember>): ActiveMember | null {
  const [first, ...rest] = members;
  if (!first) {
    return null;
  }
  let oldest = first;
  for (const m of rest) {
    if (m.joinedAt.getTime() < oldest.joinedAt.getTime()) {
      oldest = m;
    }
  }
  return oldest;
}

export function resolveRoomLanding(memberships: Array<{ id: string }>): string {
  if (memberships.length === 0) {
    return "/rooms/onboarding";
  }
  const only = memberships[0];
  if (memberships.length === 1 && only) {
    return `/rooms/${only.id}`;
  }
  return "/rooms";
}

export function getMemberDisplayName(
  member: { nickname: string | null; userName: string | null } | undefined,
  fallback = "—",
): string {
  return member?.nickname ?? member?.userName ?? fallback;
}
