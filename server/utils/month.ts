import { and, eq } from "drizzle-orm";
import { db, schema } from "@nuxthub/db";
import type { Transaction } from "./db-transaction";

export async function lockRoomForMonthWrites(tx: Transaction, roomId: string) {
  await tx
    .select({ id: schema.rooms.id })
    .from(schema.rooms)
    .where(eq(schema.rooms.id, roomId))
    .for("update");
}

export async function getMonthSnapshot(
  roomId: string,
  yyyymm: string,
  database: typeof db | Transaction = db,
) {
  if (!isValidMonthKey(yyyymm)) {
    throw new Error(`Invalid month key: ${yyyymm}`);
  }
  const rows = await database
    .select()
    .from(schema.monthSnapshots)
    .where(and(eq(schema.monthSnapshots.roomId, roomId), eq(schema.monthSnapshots.yyyymm, yyyymm)))
    .limit(1);
  return rows[0] ?? null;
}

export async function isMonthClosed(
  roomId: string,
  yyyymm: string,
  database: typeof db | Transaction = db,
): Promise<boolean> {
  const snapshot = await getMonthSnapshot(roomId, yyyymm, database);
  return snapshot?.status === "closed";
}

export function invalidMonthKeyResponse(yyyymm: string) {
  return createResponse({
    code: ApiResponseCode.InvalidRequest,
    message: `Invalid month key: ${yyyymm}`,
  });
}

export async function closedMonthResponse(
  roomId: string,
  yyyymm: string,
  database: typeof db | Transaction = db,
) {
  if (!(await isMonthClosed(roomId, yyyymm, database))) {
    return null;
  }
  return createResponse({
    code: ApiResponseCode.InvalidRequest,
    message: `Month ${yyyymm} is closed — reopen it before making changes.`,
  });
}
