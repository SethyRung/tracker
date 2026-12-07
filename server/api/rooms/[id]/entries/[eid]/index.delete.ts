import { eq } from "drizzle-orm";
import { schema } from "@nuxthub/db";
import { withDbTransaction } from "../../../../../utils/db-transaction";

export default defineEventHandler(async (event) => {
  const roomId = getRoomId(event);
  const eid = getEntryId(event);

  const ctx = await requireRoomContext(event, roomId);

  return withDbTransaction(async (tx) => {
    const entry = await lockRoomEntry(tx, roomId, eid);
    if (!entry) {
      return createResponse({
        code: ApiResponseCode.NotFound,
        message: "Entry not found",
      });
    }
    if (!canMutateEntry(entry, ctx)) {
      return createResponse({
        code: ApiResponseCode.Forbidden,
        message: entryMutationForbiddenMessage(entry.status, "delete"),
      });
    }

    const closed = await closedMonthResponse(roomId, monthKey(entry.date), tx);
    if (closed) {
      return closed;
    }
    if (entry.clearedAt) {
      return clearedEntryResponse();
    }

    await tx.delete(schema.entries).where(eq(schema.entries.id, eid));
    return createResponse({ code: ApiResponseCode.Success }, true);
  });
});
