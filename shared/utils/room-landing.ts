export function resolveRoomLanding(memberships: { id: string }[]): string {
  if (memberships.length === 0) return "/rooms/onboarding";
  const only = memberships[0];
  if (memberships.length === 1 && only) return `/rooms/${only.id}/dashboard`;
  return "/rooms";
}
