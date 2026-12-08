const labels = {
  owner: "rooms.owner",
  admin: "rooms.admin",
  member: "common.member",
} as const;

export function roomRoleLabel(role: RoomRole | null) {
  return role === null ? "members.not_joined" : labels[role];
}
