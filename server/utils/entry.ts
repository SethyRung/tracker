import { and, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import type { Transaction } from "./db-transaction";
import type { SnapshotEntry } from "../../shared/utils/recurring";

export async function findRoomEntry(roomId: string, entryId: string) {
  return db.query.entries.findFirst({
    where: (e, { eq, and }) => and(eq(e.id, entryId), eq(e.roomId, roomId)),
  });
}

export async function lockRoomEntry(tx: Transaction, roomId: string, entryId: string) {
  const [entry] = await tx
    .select()
    .from(schema.entries)
    .where(and(eq(schema.entries.id, entryId), eq(schema.entries.roomId, roomId)))
    .for("update");
  return entry;
}

export async function findEntryWeights(entryId: string, database: typeof db | Transaction = db) {
  return database.query.entryWeights.findMany({
    where: (w, { eq }) => eq(w.entryId, entryId),
  });
}

export function clearedEntryResponse() {
  return createResponse({
    code: ApiResponseCode.InvalidRequest,
    message: "An admin must approve undoing the clear before this bill can be edited or deleted.",
  });
}

export function canMutateEntry(
  entry: { status: "draft" | "published"; createdByUserId: string },
  ctx: { role: string; userId: string },
): boolean {
  if (ctx.role === "admin") {
    return true;
  }
  if (entry.status === "published") {
    return entry.createdByUserId === ctx.userId;
  }
  return false;
}

export function entryMutationForbiddenMessage(
  status: "draft" | "published",
  action: "edit" | "delete",
): string {
  return status === "draft"
    ? `Only an admin can ${action} a draft entry.`
    : `Only the creator or an admin can ${action} this entry.`;
}

export async function areActiveAttendees(
  roomId: string,
  membershipIds: ReadonlyArray<string>,
  database: typeof db | Transaction = db,
): Promise<boolean> {
  const attendeeIds = new Set(membershipIds);
  if (attendeeIds.size === 0) {
    return true;
  }
  const active = await database.query.roomMemberships.findMany({
    columns: { id: true },
    where: (m, { eq, and, inArray }) =>
      and(eq(m.roomId, roomId), eq(m.isActive, true), inArray(m.id, [...attendeeIds])),
  });
  return active.length === attendeeIds.size;
}

export async function replaceEntryWeights(
  entryId: string,
  weights: Array<SnapshotEntry>,
  tx: Transaction,
) {
  await tx.delete(schema.entryWeights).where(eq(schema.entryWeights.entryId, entryId));
  if (weights.length === 0) {
    return;
  }
  await tx.insert(schema.entryWeights).values(
    weights.map(({ membershipId, weightBps, shareMinor }) => ({
      entryId,
      membershipId,
      weightBps,
      shareMinor,
    })),
  );
}
