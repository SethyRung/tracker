export interface ActiveMember {
  id: string;
  joinedAt: Date;
}

export function pickNextAdmin(members: ReadonlyArray<ActiveMember>): ActiveMember | null {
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
