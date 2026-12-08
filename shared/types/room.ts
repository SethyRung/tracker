export const CATEGORY_RECURRING_TYPES = ["unlimited", "once", "recurring"] as const;
export type CategoryRecurringType = (typeof CATEGORY_RECURRING_TYPES)[number];

export const ROOM_ROLES = ["owner", "admin", "member"] as const;
export type RoomRole = (typeof ROOM_ROLES)[number];

export interface RoomFormMember {
  id: string;
  userId: string | null;
  nickname: string | null;
  userName: string;
  avatarUrl?: string | null;
  joinedAt?: string | Date | null;
}

export const MEMBER_COLORS = [
  "#10b981",
  "#a855f7",
  "#3b82f6",
  "#f97316",
  "#eab308",
  "#ef4444",
  "#ec4899",
  "#14b8a6",
] as const;

export type MemberColor = (typeof MEMBER_COLORS)[number];

export function isValidMemberColor(value: unknown): value is MemberColor {
  return typeof value === "string" && (MEMBER_COLORS as ReadonlyArray<string>).includes(value);
}

export function nextMemberColor(usedColors: ReadonlyArray<string>): MemberColor {
  for (const c of MEMBER_COLORS) {
    if (!usedColors.includes(c)) {
      return c;
    }
  }
  return MEMBER_COLORS[0];
}
