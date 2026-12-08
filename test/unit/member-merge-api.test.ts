import { mockEvent, responseData } from "./api-fixtures";
import type { default as MergeHandler } from "../../server/api/rooms/[id]/members/merge.post";
import type { default as ListHandler } from "../../server/api/rooms/[id]/members.get";
import type { default as OverviewHandler } from "../../server/api/rooms/[id]/overview.get";
import type { default as JoinHandler } from "../../server/api/rooms/join.post";
import type { default as PreviewInviteHandler } from "../../server/api/rooms/invites/[token].get";
import type {
  createInviteLink,
  findValidInvite,
  rotateInviteLink,
} from "../../server/utils/invite-link";
import type { default as TemplatesHandler } from "../../server/api/rooms/[id]/templates/index.get";
import type { default as CreateCategoryHandler } from "../../server/api/rooms/[id]/categories/index.post";
import type { default as CreateMemberHandler } from "../../server/api/rooms/[id]/members/index.post";
import type { default as CreateRoomHandler } from "../../server/api/rooms/index.post";
import type { default as DeleteRoomHandler } from "../../server/api/rooms/[id]/index.delete";
import type { default as RestoreRoomHandler } from "../../server/api/rooms/[id]/restore.post";
import type { default as UpdateMemberHandler } from "../../server/api/rooms/[id]/members/[mid]/index.patch";
import type { default as LeaveHandler } from "../../server/api/rooms/[id]/membership.delete";
import type { default as SettlementHandler } from "../../server/api/rooms/[id]/settle/[yyyymm].get";
import type { default as UpdateClearingHandler } from "../../server/api/rooms/[id]/entries/clearing.patch";
import type { default as DeleteBillHandler } from "../../server/api/rooms/[id]/entries/[eid]/index.delete";
import type { default as CloseMonthHandler } from "../../server/api/rooms/[id]/months/[yyyymm]/close.post";
import type { syncEntryToTemplate as SyncEntryToTemplateHandler } from "../../server/utils/recurring";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { readBody } from "h3";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiResponseCode } from "../../shared/types/response";
import { isValidMonthKey, monthRange, now } from "../../shared/utils/date";
import { hashToken, INVITE_TOKEN_LENGTH, randomBase62 } from "../../shared/utils/invite-token";
import {
  alreadyMaterialized,
  equalSplitSnapshot,
  isValidAmountSplit,
  planDraftForTemplate,
} from "../../shared/utils/recurring";
import { formatMoney, roundDisplayMinor } from "../../shared/types/money";
import { CATEGORY_RECURRING_TYPES } from "../../shared/types/room";
import { buildOverviewSettlement } from "../../shared/utils/overview";
import {
  canAdministerRoom,
  canDeleteRoom,
  canManageRoomMember,
  getMemberDisplayName,
  isPurgeEligible,
  isRoomActive,
  pickOldestMember,
  ROOM_DELETE_ARCHIVE_TOLERANCE_MS,
  ROOM_PURGE_AFTER_DAYS,
  wasArchivedByRoomDelete,
} from "../../shared/utils/room";
import {
  formatSuggestedTransfer,
  settle,
  suggestSettlementTransfers,
} from "../../shared/utils/settle";

interface DatabaseMocks {
  db: unknown;
  schema: unknown;
}
const context = vi.hoisted<DatabaseMocks>(() => ({ db: null, schema: null }));
const joiningUser = {
  id: "user-b",
  email: "sokha@example.com",
  emailVerified: true,
  phone: "+85512345678",
};
vi.mock("@nuxthub/db", () => ({
  get db() {
    return context.db;
  },
  get schema() {
    return context.schema;
  },
}));
vi.mock("#auth/schema", async () => {
  const { pgTable, text } = await import("drizzle-orm/pg-core");
  return {
    user: pgTable("user", {
      id: text("id").primaryKey(),
      name: text("name"),
      email: text("email"),
      image: text("image"),
    }),
  };
});
vi.mock("#shared/utils/overview", async () => import("../../shared/utils/overview"));

let merge: typeof MergeHandler;
let list: typeof ListHandler;
let overview: typeof OverviewHandler;
let join: typeof JoinHandler;
let previewInvite: typeof PreviewInviteHandler;
let inviteUtils: {
  createInviteLink: typeof createInviteLink;
  findValidInvite: typeof findValidInvite;
  rotateInviteLink: typeof rotateInviteLink;
};
let templates: typeof TemplatesHandler;
let createCategory: typeof CreateCategoryHandler;
let createMember: typeof CreateMemberHandler;
let createRoom: typeof CreateRoomHandler;
let deleteRoom: typeof DeleteRoomHandler;
let restoreRoom: typeof RestoreRoomHandler;
let updateMember: typeof UpdateMemberHandler;
let leave: typeof LeaveHandler;
let settlement: typeof SettlementHandler;
let updateClearing: typeof UpdateClearingHandler;
let deleteBill: typeof DeleteBillHandler;
let closeMonth: typeof CloseMonthHandler;
let syncEntryToTemplate: typeof SyncEntryToTemplateHandler;
let actorMembershipId: string;
let targetMembershipId: string;
let client: PGlite;

beforeAll(async () => {
  client = new PGlite();
  const migrationDir = "server/db/migrations/postgresql";
  const migrations = (await readdir(migrationDir)).filter((file) => file.endsWith(".sql")).sort();
  for (const migration of migrations) {
    if (migration === "0007_crazy_gideon.sql") {
      await client.exec(`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES ('admin', 'Admin', 'admin@example.com', true, now(), now()), ('user-a', 'Member', 'member@example.com', true, now(), now()), ('user-b', 'Sokha', 'sokha@example.com', true, now(), now());
        INSERT INTO rooms (id, name, created_by_user_id, deleted_at, deleted_by_user_id) VALUES
          ('legacy-active', 'Legacy', 'admin', NULL, NULL),
          ('legacy-archived', 'Archived', 'admin', '2026-06-01', 'user-a'),
          ('legacy-empty', 'Empty', 'admin', NULL, NULL);
        INSERT INTO room_memberships (id, room_id, user_id, role, joined_at, is_active, left_at) VALUES
          ('legacy-creator', 'legacy-active', 'admin', 'admin', '2026-01-02', true, NULL),
          ('legacy-admin', 'legacy-active', 'user-a', 'admin', '2026-01-01', true, NULL),
          ('legacy-former', 'legacy-archived', 'admin', 'admin', '2026-01-01', false, '2026-05-01'),
          ('legacy-deleter', 'legacy-archived', 'user-a', 'admin', '2026-05-01', false, '2026-06-01');`);
    }
    await client.exec(await readFile(`${migrationDir}/${migration}`, "utf8"));
  }
  await client.exec(
    "INSERT INTO rooms (id, name, created_by_user_id) VALUES ('room-a', 'Home', 'admin')",
  );
  const schema = await import("../../server/db/schema");
  context.schema = schema;
  context.db = drizzle(client, { schema, casing: "snake_case" });
  vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
  vi.stubGlobal("createError", (options: { statusCode: number }) =>
    Object.assign(new Error(), options),
  );
  vi.stubGlobal("getRoomId", () => "room-a");
  vi.stubGlobal("requireRoomAdmin", async () => ({ userId: "admin" }));
  vi.stubGlobal("requireRoomContext", async () => ({
    userId: actorMembershipId === "member-a" ? "user-a" : "admin",
    role: "admin",
    room: { id: "room-a", name: "Home" },
    membership: { id: actorMembershipId },
  }));
  vi.stubGlobal("getMembershipId", () => targetMembershipId);
  vi.stubGlobal("requireUserSession", async () => ({ user: joiningUser }));
  vi.stubGlobal("readBody", readBody);
  inviteUtils = await import("../../server/utils/invite-link");
  vi.stubGlobal("findValidInvite", inviteUtils.findValidInvite);
  vi.stubGlobal("createInviteLink", inviteUtils.createInviteLink);
  vi.stubGlobal("hashToken", hashToken);
  vi.stubGlobal("randomBase62", randomBase62);
  vi.stubGlobal("INVITE_TOKEN_LENGTH", INVITE_TOKEN_LENGTH);
  vi.stubGlobal("now", now);
  vi.stubGlobal("useRuntimeConfig", () => ({
    onesignal: { restApiKey: "" },
    public: { siteUrl: "http://localhost:3000", onesignal: { appId: "" } },
  }));
  vi.stubGlobal("getRouterParam", () => "token");
  vi.stubGlobal("nextMemberColor", () => "#abcdef");
  vi.stubGlobal(
    "readValidatedBody",
    <Result>(event: { body: unknown }, parse: (body: unknown) => Result) => parse(event.body),
  );
  vi.stubGlobal(
    "getValidatedQuery",
    <Result>(event: { query: unknown }, parse: (query: unknown) => Result) => parse(event.query),
  );
  vi.stubGlobal("isValidMonthKey", isValidMonthKey);
  vi.stubGlobal("monthRange", monthRange);
  vi.stubGlobal("monthKey", () => "2026-06");
  vi.stubGlobal("getMonthKeyParam", () => "2026-06");
  vi.stubGlobal("formatMoney", formatMoney);
  vi.stubGlobal("formatSuggestedTransfer", formatSuggestedTransfer);
  vi.stubGlobal("roundDisplayMinor", roundDisplayMinor);
  vi.stubGlobal("CATEGORY_RECURRING_TYPES", CATEGORY_RECURRING_TYPES);
  vi.stubGlobal("isValidAmountSplit", isValidAmountSplit);
  vi.stubGlobal("buildOverviewSettlement", buildOverviewSettlement);
  vi.stubGlobal("getMemberDisplayName", getMemberDisplayName);
  vi.stubGlobal("canAdministerRoom", canAdministerRoom);
  vi.stubGlobal("canManageRoomMember", canManageRoomMember);
  vi.stubGlobal("pickOldestMember", pickOldestMember);
  vi.stubGlobal("canDeleteRoom", canDeleteRoom);
  vi.stubGlobal("isRoomActive", isRoomActive);
  vi.stubGlobal("isPurgeEligible", isPurgeEligible);
  vi.stubGlobal("ROOM_PURGE_AFTER_DAYS", ROOM_PURGE_AFTER_DAYS);
  vi.stubGlobal("ROOM_DELETE_ARCHIVE_TOLERANCE_MS", ROOM_DELETE_ARCHIVE_TOLERANCE_MS);
  vi.stubGlobal("wasArchivedByRoomDelete", wasArchivedByRoomDelete);
  vi.stubGlobal("equalSplitSnapshot", equalSplitSnapshot);
  vi.stubGlobal("settle", settle);
  vi.stubGlobal("suggestSettlementTransfers", suggestSettlementTransfers);
  vi.stubGlobal("getMonthSnapshot", async () => null);
  vi.stubGlobal("BPS_TOTAL", 10_000);
  vi.stubGlobal("alreadyMaterialized", alreadyMaterialized);
  vi.stubGlobal("planDraftForTemplate", planDraftForTemplate);
  const roomUtils = await import("../../server/utils/room");
  const recurringUtils = await import("../../server/utils/recurring");
  const settlementUtils = await import("../../server/utils/settle");
  const entryUtils = await import("../../server/utils/entry");
  const monthUtils = await import("../../server/utils/month");
  vi.stubGlobal("isRoomActiveCondition", roomUtils.isRoomActiveCondition);
  vi.stubGlobal("lockActiveRoom", roomUtils.lockActiveRoom);
  vi.stubGlobal("findActiveRoomMember", roomUtils.findActiveRoomMember);
  vi.stubGlobal("materializeRecurringDrafts", recurringUtils.materializeRecurringDrafts);
  syncEntryToTemplate = recurringUtils.syncEntryToTemplate;
  vi.stubGlobal("pruneSnapshot", (await import("../../shared/utils/recurring")).pruneSnapshot);
  vi.stubGlobal("replaceEntryWeights", entryUtils.replaceEntryWeights);
  vi.stubGlobal("settleRoom", settlementUtils.settleRoom);
  vi.stubGlobal("lockRoomEntry", entryUtils.lockRoomEntry);
  vi.stubGlobal("findEntryWeights", entryUtils.findEntryWeights);
  vi.stubGlobal("clearedEntryResponse", entryUtils.clearedEntryResponse);
  vi.stubGlobal("lockRoomForMonthWrites", monthUtils.lockRoomForMonthWrites);
  vi.stubGlobal("closedMonthResponse", monthUtils.closedMonthResponse);
  vi.stubGlobal("canMutateEntry", entryUtils.canMutateEntry);
  vi.stubGlobal("getEntryId", () => "bill-a");
  vi.stubGlobal("newId", () => crypto.randomUUID());
  vi.stubGlobal("ApiResponseCode", ApiResponseCode);
  vi.stubGlobal("createResponse", (status: unknown, data?: unknown) => ({ status, data }));
  merge = (await import("../../server/api/rooms/[id]/members/merge.post")).default;
  list = (await import("../../server/api/rooms/[id]/members.get")).default;
  overview = (await import("../../server/api/rooms/[id]/overview.get")).default;
  join = (await import("../../server/api/rooms/join.post")).default;
  previewInvite = (await import("../../server/api/rooms/invites/[token].get")).default;
  templates = (await import("../../server/api/rooms/[id]/templates/index.get")).default;
  createCategory = (await import("../../server/api/rooms/[id]/categories/index.post")).default;
  createMember = (await import("../../server/api/rooms/[id]/members/index.post")).default;
  createRoom = (await import("../../server/api/rooms/index.post")).default;
  deleteRoom = (await import("../../server/api/rooms/[id]/index.delete")).default;
  restoreRoom = (await import("../../server/api/rooms/[id]/restore.post")).default;
  updateMember = (await import("../../server/api/rooms/[id]/members/[mid]/index.patch")).default;
  leave = (await import("../../server/api/rooms/[id]/membership.delete")).default;
  settlement = (await import("../../server/api/rooms/[id]/settle/[yyyymm].get")).default;
  updateClearing = (await import("../../server/api/rooms/[id]/entries/clearing.patch")).default;
  deleteBill = (await import("../../server/api/rooms/[id]/entries/[eid]/index.delete")).default;
  closeMonth = (await import("../../server/api/rooms/[id]/months/[yyyymm]/close.post")).default;
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await client?.close();
});
beforeEach(async () => {
  actorMembershipId = "admin-member";
  targetMembershipId = "placeholder-a";
  joiningUser.id = "user-b";
  joiningUser.emailVerified = true;
  joiningUser.phone = "+85512345678";
  await client.exec(`DELETE FROM notifications; DELETE FROM invite_links; DELETE FROM member_merges; DELETE FROM entry_weights; DELETE FROM entries; DELETE FROM recurring_templates; DELETE FROM categories; DELETE FROM month_snapshots; DELETE FROM room_memberships WHERE room_id = 'room-a';
    UPDATE rooms SET deleted_at = NULL, deleted_by_user_id = NULL WHERE id = 'room-a';
    INSERT INTO room_memberships (id, room_id, user_id, nickname, joined_at, contact_email, contact_phone) VALUES ('placeholder-a', 'room-a', NULL, 'Sokha', '2026-01-01', 'sokha@example.com', '+85512345678'), ('member-a', 'room-a', 'user-a', NULL, '2026-01-03', NULL, NULL);
    INSERT INTO invite_links (token_hash, room_id, created_by_membership_id, expires_at) VALUES ('token', 'room-a', 'member-a', '2099-01-01');`);
  await client.query("UPDATE invite_links SET token_hash = $1", [await hashToken("token")]);
});

function clear(...entryIds: Array<string>) {
  return updateClearing(mockEvent({ body: { action: "clear", entryIds } }));
}

function requestUndo(entryId: string) {
  return updateClearing(mockEvent({ body: { action: "request_undo", entryId } }));
}

function review(entryId: string, action: "approve_undo" | "decline_undo", requestedAt: Date) {
  return updateClearing(mockEvent({ body: { action, entryId, requestedAt } }));
}

async function undoRequestedAt(entryId: string) {
  const view = await overview(mockEvent({ query: { month: "2026-06" } }));
  return responseData(view).entries.find((entry) => entry.id === entryId)!.clearUndoRequestedAt!;
}

describe("notification read actions", () => {
  it("requires an explicit mark-all action and scopes it to the signed-in user", async () => {
    const markRead = (await import("../../server/api/notifications/read.post")).default;
    await client.exec(`
      INSERT INTO notifications (id, user_id, type, title, body) VALUES
        ('mine', 'user-b', 'bill_cleared', 'Room', 'Cleared'),
        ('other', 'user-a', 'bill_cleared', 'Room', 'Cleared');
    `);
    function request(body: string) {
      const event = Object.assign(mockEvent(), { _requestBody: body });
      event.node.req.method = "POST";
      event.node.req.headers["content-type"] = "application/json";
      return markRead(event);
    }
    await expect(request("{")).rejects.toMatchObject({ statusCode: 400 });
    expect((await request("{}")).status.code).toBe(ApiResponseCode.ValidationError);
    expect(
      (await client.query("SELECT id FROM notifications WHERE read_at IS NOT NULL")).rows,
    ).toEqual([]);
    expect((await request('{"action":"all"}')).status.code).toBe(ApiResponseCode.Success);
    expect(
      (await client.query("SELECT id FROM notifications WHERE read_at IS NOT NULL")).rows,
    ).toEqual([{ id: "mine" }]);
  });
});

describe("bill clearing", () => {
  beforeEach(async () => {
    actorMembershipId = "member-a";
    await client.exec(`
      INSERT INTO room_memberships (id, room_id, user_id, role)
        VALUES ('admin-member', 'room-a', 'admin', 'admin');
      INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id, split_equally)
        VALUES ('bill-a', 'room-a', 'USD', 9000, '2026-06-10', 'member-a', 'published', 'user-a', true),
               ('bill-khr', 'room-a', 'KHR', 16000, '2026-06-10', 'member-a', 'published', 'admin', false),
               ('admin-bill', 'room-a', 'USD', 1000, '2026-06-10', 'admin-member', 'published', 'admin', false);
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps, share_minor)
        VALUES ('bill-a', 'admin-member', 3334, NULL), ('bill-a', 'member-a', 3333, NULL),
               ('bill-a', 'placeholder-a', 3333, NULL), ('bill-khr', 'admin-member', 10000, 16000),
               ('admin-bill', 'placeholder-a', 10000, 1000);
    `);
  });

  it("clears several bills the member paid, without changing spending or other bills", async () => {
    await client.exec(`
      INSERT INTO categories (id, room_id, name) VALUES ('food', 'room-a', 'Food');
      UPDATE entries SET category_id = 'food', notes = 'Groceries' WHERE id = 'bill-a';
    `);
    const cleared = await clear("bill-a", "bill-khr", "bill-a");
    expect(cleared.status.code).toBe(ApiResponseCode.Success);
    expect(cleared.data).toMatchObject({
      clearedAt: expect.any(String),
      bills: expect.arrayContaining([
        {
          id: "bill-a",
          date: "2026-06-10T00:00:00.000Z",
          notes: "Groceries",
          categoryName: "Food",
          paidBy: "Member",
          currency: "USD",
          amountMinor: 9000,
        },
        {
          id: "bill-khr",
          date: "2026-06-10T00:00:00.000Z",
          notes: null,
          categoryName: null,
          paidBy: "Member",
          currency: "KHR",
          amountMinor: 16_000,
        },
      ]),
      plans: [
        {
          currency: "USD",
          suggestTransfer: expect.arrayContaining([
            {
              fromMembershipId: "admin-member",
              fromName: "Admin",
              toMembershipId: "member-a",
              toName: "Member",
              amountMinor: 3000,
            },
            {
              fromMembershipId: "placeholder-a",
              fromName: "Sokha",
              toMembershipId: "member-a",
              toName: "Member",
              amountMinor: 3000,
            },
          ]),
        },
        {
          currency: "KHR",
          suggestTransfer: [
            {
              fromMembershipId: "admin-member",
              fromName: "Admin",
              toMembershipId: "member-a",
              toName: "Member",
              amountMinor: 16_000,
            },
          ],
        },
      ],
    });
    const repeated = await clear("bill-a", "bill-khr");
    expect(repeated.status.code).toBe(ApiResponseCode.Success);
    expect(repeated.data).toMatchObject({
      clearedAt: null,
      bills: [],
      plans: expect.arrayContaining([
        { currency: "USD", suggestTransfer: [] },
        { currency: "KHR", suggestTransfer: [] },
      ]),
    });
    const inbox = await client.query("SELECT user_id, body_km FROM notifications");
    expect(inbox.rows).toEqual([{ user_id: "admin", body_km: expect.stringContaining("2") }]);
    const view = await overview(mockEvent({ query: { month: "2026-06" } }));
    expect(responseData(view).entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "bill-a", amountMinor: 9000, clearedAt: expect.any(Date) }),
        expect.objectContaining({
          id: "bill-khr",
          amountMinor: 16_000,
          clearedAt: expect.any(Date),
        }),
        expect.objectContaining({ id: "admin-bill", clearedAt: null }),
      ]),
    );
    expect(responseData(view).settlement.usd.suggestTransfer).toMatchObject([
      { amountMinor: 1000 },
    ]);
    const result = await settlement(mockEvent());
    expect(responseData(result).usd.members).toContainEqual(
      expect.objectContaining({ membershipId: "member-a", paid: 9000, owed: 3000, balance: 0 }),
    );
    expect(responseData(result).usd.suggestTransfer).toMatchObject([{ amountMinor: 1000 }]);
    expect(responseData(result).khr.suggestTransfer).toEqual([]);
    expect((await deleteBill(mockEvent())).status.code).toBe(ApiResponseCode.InvalidRequest);
  });

  it("rejects the entire batch if any bill belongs to another payer, is missing, or is a draft", async () => {
    expect((await clear("bill-a", "admin-bill")).status.code).toBe(ApiResponseCode.Forbidden);
    expect((await clear("bill-a", "missing")).status.code).toBe(ApiResponseCode.NotFound);
    await client.exec("UPDATE entries SET status = 'draft' WHERE id = 'bill-khr'");
    expect((await clear("bill-a", "bill-khr")).status.code).toBe(ApiResponseCode.InvalidRequest);
    const { rows } = await client.query("SELECT id FROM entries WHERE cleared_at IS NOT NULL");
    expect(rows).toEqual([]);
  });

  it("rolls back clearing when the inbox insert fails", async () => {
    await client.exec(
      "ALTER TABLE notifications ADD CONSTRAINT reject_test_clear CHECK (type <> 'bill_cleared')",
    );
    try {
      await expect(clear("bill-a")).rejects.toThrow();
      const { rows } = await client.query("SELECT cleared_at FROM entries WHERE id = 'bill-a'");
      expect(rows).toEqual([{ cleared_at: null }]);
    } finally {
      await client.exec("ALTER TABLE notifications DROP CONSTRAINT reject_test_clear");
    }
  });

  it("keeps bills cleared until the admin approves the request", async () => {
    await clear("bill-a", "bill-khr");
    expect((await requestUndo("bill-a")).status.code).toBe(ApiResponseCode.Success);
    expect((await requestUndo("bill-khr")).status.code).toBe(ApiResponseCode.Success);
    const usdRequest = await undoRequestedAt("bill-a");
    const khrRequest = await undoRequestedAt("bill-khr");
    expect((await requestUndo("bill-a")).status.code).toBe(ApiResponseCode.Success);
    expect(await undoRequestedAt("bill-a")).toEqual(usdRequest);
    expect((await review("bill-a", "approve_undo", usdRequest)).status.code).toBe(
      ApiResponseCode.Forbidden,
    );
    expect(responseData(await settlement(mockEvent())).khr.suggestTransfer).toEqual([]);

    actorMembershipId = "admin-member";
    expect((await closeMonth(mockEvent())).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect((await review("bill-a", "approve_undo", new Date(0))).status.code).toBe(
      ApiResponseCode.InvalidRequest,
    );
    expect((await review("bill-a", "approve_undo", usdRequest)).status.code).toBe(
      ApiResponseCode.Success,
    );
    expect((await review("bill-khr", "decline_undo", khrRequest)).status.code).toBe(
      ApiResponseCode.Success,
    );
    const result = await settlement(mockEvent());
    expect(
      responseData(result).usd.suggestTransfer.reduce(
        (sum, transfer) => sum + transfer.amountMinor,
        0,
      ),
    ).toBe(6000);
    expect(responseData(result).khr.suggestTransfer).toEqual([]);
    expect((await closeMonth(mockEvent())).status.code).toBe(ApiResponseCode.Success);
    actorMembershipId = "member-a";
    expect((await clear("bill-a")).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect((await requestUndo("bill-khr")).status.code).toBe(ApiResponseCode.InvalidRequest);
  });

  it("protects a cleared bill from template updates", async () => {
    await clear("bill-a");
    const template = {
      id: "template-a",
      roomId: "room-a",
      currency: "USD" as const,
      amountMinor: 12_000,
      paidByMembershipId: "member-a",
      splitEqually: true,
      memberSnapshot: [
        { membershipId: "admin-member", weightBps: 3334 },
        { membershipId: "member-a", weightBps: 3333 },
        { membershipId: "placeholder-a", weightBps: 3333 },
      ],
    };
    expect(await syncEntryToTemplate("bill-a", template)).toBe("cleared");
  });
});

describe("placeholder room members", () => {
  it("lets an admin update a placeholder inside a transaction", async () => {
    await client.exec(
      "INSERT INTO room_memberships (id, room_id, user_id, role) VALUES ('admin-member', 'room-a', 'admin', 'admin')",
    );
    const result = await updateMember(mockEvent({ body: { nickname: "Dara" } }));
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const members = await list(mockEvent());
    expect(responseData(members).find((member) => member.id === "placeholder-a")?.nickname).toBe(
      "Dara",
    );
  });

  it("lets an admin add a member without an account", async () => {
    const result = await createMember(
      mockEvent({
        body: { name: "Dara", email: "Dara@Example.com", phone: "+855 12 345 999" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const members = await list(mockEvent());
    expect(
      responseData(members).find((member) => member.id === responseData(result).id),
    ).toMatchObject({
      nickname: "Dara",
      userId: null,
      email: "dara@example.com",
      contactPhone: "+85512345999",
    });
  });
});

describe("room ownership", () => {
  it("backfills an owner for active, archived, and empty legacy rooms", async () => {
    const { rows } = await client.query(`SELECT room_id, user_id, is_active
      FROM room_memberships WHERE room_id LIKE 'legacy-%' AND role = 'owner' ORDER BY room_id`);
    expect(rows).toEqual([
      { room_id: "legacy-active", user_id: "admin", is_active: true },
      { room_id: "legacy-archived", user_id: "user-a", is_active: false },
      { room_id: "legacy-empty", user_id: "admin", is_active: true },
    ]);
    await expect(
      client.exec("UPDATE room_memberships SET role = 'owner' WHERE id = 'legacy-admin'"),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("makes the creator the owner and grants admin access", async () => {
    const room = responseData(await createRoom(mockEvent({ body: { name: "New room" } })));
    const { requireRoomAdmin } = await import("../../server/utils/room");
    await expect(requireRoomAdmin(mockEvent(), room.id)).resolves.toMatchObject({ role: "owner" });
    await client.query("DELETE FROM rooms WHERE id = $1", [room.id]);
  });

  it("lets only the owner assign and revoke admin access for a joined roommate", async () => {
    await client.exec(
      "INSERT INTO room_memberships (id, room_id, user_id, role) VALUES ('admin-member', 'room-a', 'admin', 'owner')",
    );
    expect((await updateMember(mockEvent({ body: { role: "admin" } }))).status.code).toBe(
      ApiResponseCode.Forbidden,
    );

    targetMembershipId = "member-a";
    expect(responseData(await updateMember(mockEvent({ body: { role: "admin" } })))).toMatchObject({
      role: "admin",
    });
    actorMembershipId = "member-a";
    targetMembershipId = "admin-member";
    expect((await updateMember(mockEvent({ body: { role: "member" } }))).status.code).toBe(
      ApiResponseCode.Forbidden,
    );
    const { departRoomMember } = await import("../../server/utils/room");
    expect((await departRoomMember("room-a", "admin-member", "member-a")).status.code).toBe(
      ApiResponseCode.Forbidden,
    );

    actorMembershipId = "admin-member";
    targetMembershipId = "member-a";
    expect(responseData(await updateMember(mockEvent({ body: { role: "member" } })))).toMatchObject(
      { role: "member" },
    );
  });

  it("lets only the owner archive and restore the room", async () => {
    await client.exec(`INSERT INTO room_memberships (id, room_id, user_id, role) VALUES ('admin-member', 'room-a', 'admin', 'owner');
      UPDATE room_memberships SET role = 'admin' WHERE id = 'member-a';`);
    actorMembershipId = "member-a";
    expect((await deleteRoom(mockEvent())).status.code).toBe(ApiResponseCode.Forbidden);

    await client.exec(
      "UPDATE room_memberships SET is_active = false WHERE room_id = 'room-a' AND role <> 'owner'",
    );
    actorMembershipId = "admin-member";
    expect((await deleteRoom(mockEvent())).status.code).toBe(ApiResponseCode.Success);

    joiningUser.id = "user-a";
    await expect(restoreRoom(mockEvent())).rejects.toMatchObject({ statusCode: 403 });
    joiningUser.id = "admin";
    expect((await restoreRoom(mockEvent())).status.code).toBe(ApiResponseCode.Success);
    const { rows } = await client.query(
      "SELECT id, role FROM room_memberships WHERE room_id = 'room-a' AND is_active",
    );
    expect(rows).toEqual([{ id: "admin-member", role: "owner" }]);
  });
});

describe("leaving a room", () => {
  it("revokes the member’s access and preserves their existing share", async () => {
    joiningUser.id = "user-a";
    await client.exec(`INSERT INTO room_memberships (id, room_id, user_id, role) VALUES ('admin-member', 'room-a', 'admin', 'admin');
      INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 500, '2026-06-10', 'admin-member', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps) VALUES ('bill-a', 'member-a', 10000);`);

    expect((await leave(mockEvent())).data).toMatchObject({ ok: true, promotedMembershipId: null });
    await expect(leave(mockEvent())).rejects.toMatchObject({ statusCode: 403 });
    const result = await settlement(mockEvent());
    expect(responseData(result).usd.members).toContainEqual(
      expect.objectContaining({ membershipId: "member-a", balance: -500 }),
    );
  });

  it.each([
    ["member", "older-account"],
    ["admin", "newer-account"],
  ])(
    "gives ownership to the longest-standing eligible account with a %s present",
    async (newerRole, nextOwner) => {
      joiningUser.id = "user-a";
      await client.exec(`UPDATE room_memberships SET role = 'owner' WHERE id = 'member-a';
      INSERT INTO room_memberships (id, room_id, user_id, role, joined_at) VALUES ('older-account', 'room-a', 'admin', 'member', '2026-01-04'), ('newer-account', 'room-a', 'user-b', '${newerRole}', '2026-01-05');`);

      expect((await leave(mockEvent())).data).toMatchObject({
        promotedMembershipId: nextOwner,
      });
      const { rows } = await client.query(
        "SELECT id FROM room_memberships WHERE room_id = 'room-a' AND role = 'owner'",
      );
      expect(rows).toEqual([{ id: nextOwner }]);
    },
  );

  it("keeps the owner in the room when only placeholders remain", async () => {
    joiningUser.id = "user-a";
    await client.exec("UPDATE room_memberships SET role = 'owner' WHERE id = 'member-a'");

    expect((await leave(mockEvent())).status.code).toBe(ApiResponseCode.InvalidRequest);
    const { rows } = await client.query(
      "SELECT is_active, left_at FROM room_memberships WHERE id = 'member-a'",
    );
    expect(rows).toEqual([{ is_active: true, left_at: null }]);
  });
});

describe("joining with a placeholder", () => {
  it("links the existing member when verified email and phone match", async () => {
    const result = await join(mockEvent({ body: { token: "token" } }));
    expect(responseData(result).membershipId).toBe("placeholder-a");
    const members = await list(mockEvent());
    expect(responseData(members).find((member) => member.id === "placeholder-a")).toMatchObject({
      userId: "user-b",
      role: "member",
    });
  });

  it("creates a separate member if the phone does not match", async () => {
    joiningUser.phone = "+85599888777";
    const result = await join(mockEvent({ body: { token: "token" } }));
    expect(responseData(result).membershipId).not.toBe("placeholder-a");
    const members = await list(mockEvent());
    expect(
      responseData(members).find((member) => member.id === "placeholder-a")?.userId,
    ).toBeNull();
  });

  it("claims a matching placeholder even when email is unverified", async () => {
    joiningUser.emailVerified = false;
    const result = await join(mockEvent({ body: { token: "token" } }));
    expect(responseData(result).membershipId).toBe("placeholder-a");
  });

  it("does not claim a placeholder when multiple members match", async () => {
    await client.exec(
      `INSERT INTO room_memberships (id, room_id, nickname, contact_email, contact_phone) VALUES ('placeholder-b', 'room-a', 'Sokha', 'sokha@example.com', '+85512345678')`,
    );
    const result = await join(mockEvent({ body: { token: "token" } }));
    expect(responseData(result).membershipId).not.toBe("placeholder-a");
    expect(responseData(result).membershipId).not.toBe("placeholder-b");
  });

  it("does not merge a placeholder when the account is already a member", async () => {
    joiningUser.id = "user-a";
    try {
      const result = await join(mockEvent({ body: { token: "token" } }));
      expect(result.data).toMatchObject({ membershipId: "member-a", alreadyMember: true });
      const members = await list(mockEvent());
      expect(
        responseData(members).find((member) => member.id === "placeholder-a")?.userId,
      ).toBeNull();
    } finally {
      joiningUser.id = "user-b";
    }
  });
});

describe("shared room invites", () => {
  it("lets multiple new members preview and join with the same invite", async () => {
    const first = await join(mockEvent({ body: { token: "token" } }));
    expect(first.status.code).toBe(ApiResponseCode.Success);

    joiningUser.id = "admin";
    const preview = await previewInvite(mockEvent());
    expect(preview.status.code).toBe(ApiResponseCode.Success);
    expect(preview.data?.alreadyMember).toBe(false);

    const second = await join(mockEvent({ body: { token: "token" } }));
    expect(second.status.code).toBe(ApiResponseCode.Success);
    expect(second.data?.membershipId).not.toBe(first.data?.membershipId);
  });

  it("allows accepting the same invite again without duplicating membership", async () => {
    const first = await join(mockEvent({ body: { token: "token" } }));
    const second = await join(mockEvent({ body: { token: "token" } }));
    expect(second.data).toMatchObject({
      membershipId: first.data?.membershipId,
      alreadyMember: true,
    });
  });

  it("rejects an expired invite even after someone has joined", async () => {
    await join(mockEvent({ body: { token: "token" } }));
    await client.exec("UPDATE invite_links SET expires_at = '2000-01-01'");
    const result = await join(mockEvent({ body: { token: "token" } }));
    expect(result.status).toMatchObject({
      code: ApiResponseCode.InvalidRequest,
      message: "This invite link has expired.",
    });
  });

  it("revokes used and unused invites when rotating the room link", async () => {
    await join(mockEvent({ body: { token: "token" } }));
    const unused = await inviteUtils.createInviteLink("member-a", "room-a");
    const rotated = await inviteUtils.rotateInviteLink("member-a", "room-a");

    expect(await inviteUtils.findValidInvite("token")).toMatchObject({ ok: false });
    expect(await inviteUtils.findValidInvite(unused.joinUrl.split("/").pop()!)).toMatchObject({
      ok: false,
    });
    expect(await inviteUtils.findValidInvite(rotated.joinUrl.split("/").pop()!)).toMatchObject({
      ok: true,
    });
  });
});

describe("placeholder recurring bills", () => {
  it("materializes a recurring bill paid by a placeholder", async () => {
    const result = await createCategory(
      mockEvent({
        body: {
          name: "Rent",
          recurringType: "recurring",
          currency: "USD",
          amountMinor: 1200,
          dayOfMonth: 1,
          isActive: true,
          paidByMembershipId: "placeholder-a",
          memberSnapshot: [{ membershipId: "placeholder-a", weightBps: 10_000 }],
        },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const view = await overview(mockEvent({ query: { month: "2026-06" } }));
    expect(responseData(view).entries[0]).toMatchObject({
      paidByMembershipId: "placeholder-a",
      amountMinor: 1200,
      status: "published",
    });
  });
});

describe("merge room members", () => {
  it("lets an admin merge a placeholder into an account-linked member", async () => {
    const result = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const members = await list(mockEvent());
    expect(responseData(members).map((member: { id: string }) => member.id)).toEqual(["member-a"]);
  });

  it.each([
    ["room nickname", "Dara", "Dara"],
    ["account name", null, "Member"],
  ])("uses the joined member's %s for merged bills", async (_description, nickname, expected) => {
    await client.query("UPDATE room_memberships SET nickname = $1 WHERE id = 'member-a'", [
      nickname,
    ]);
    await client.exec(`INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 1000, '2026-06-10', 'placeholder-a', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps) VALUES ('bill-a', 'placeholder-a', 10000);`);
    const result = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const view = await overview(mockEvent({ query: { month: "2026-06" } }));
    const payer = responseData(view).members.find(
      (member) => member.id === responseData(view).entries[0]?.paidByMembershipId,
    );
    expect(payer?.nickname || payer?.userName).toBe(expected);
  });

  it.each([
    [null, null, null],
    [600, 400, 1000],
  ])("preserves combined shares %s and %s on the same bill", async (source, target, combined) => {
    await client.exec(`INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 1000, '2026-06-10', 'placeholder-a', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps, share_minor)
      VALUES ('bill-a', 'placeholder-a', 5000, ${source ?? "NULL"}), ('bill-a', 'member-a', 5000, ${target ?? "NULL"});`);
    const result = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const view = await overview(mockEvent({ query: { month: "2026-06" } }));
    expect(responseData(view).entries[0]).toMatchObject({
      paidByMembershipId: "member-a",
      weights: [{ membershipId: "member-a", weightBps: 10_000, shareMinor: combined }],
    });
    expect(
      responseData(view).settlement.usd.members.find((member) => member.membershipId === "member-a")
        ?.balance,
    ).toBe(0);
  });

  it("hides a merged placeholder while retaining a former member with a balance", async () => {
    await client.exec(`INSERT INTO room_memberships (id, room_id, user_id, nickname, joined_at, left_at, is_active) VALUES ('former-a', 'room-a', 'admin', 'Former', '2026-01-02', '2026-06-30', false);
      INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 600, '2026-06-10', 'former-a', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps) VALUES ('bill-a', 'member-a', 10000);`);
    const merged = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(merged.status.code).toBe(ApiResponseCode.Success);
    const result = await settlement(mockEvent());
    expect(responseData(result).usd.members.map((member) => member.membershipId)).toEqual([
      "former-a",
      "member-a",
    ]);
    expect(responseData(result).usd.suggestTransfer).toMatchObject([
      { fromMembershipId: "member-a", toMembershipId: "former-a", amountMinor: 600 },
    ]);
  });

  it("retains a merged placeholder if it still has financial activity", async () => {
    await merge(mockEvent({ body: { sourceId: "placeholder-a", targetId: "member-a" } }));
    await client.exec(`INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 100, '2026-06-10', 'placeholder-a', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps) VALUES ('bill-a', 'member-a', 10000);`);
    const result = await settlement(mockEvent());
    expect(
      responseData(result).usd.members.find((member) => member.membershipId === "placeholder-a")
        ?.balance,
    ).toBe(100);
  });

  it("rejects a merge if rounding would change another member's historical balance", async () => {
    await client.exec(`INSERT INTO room_memberships (id, room_id, user_id, joined_at) VALUES ('admin-member', 'room-a', 'admin', '2026-01-02');
      INSERT INTO entries (id, room_id, currency, amount_minor, date, paid_by_membership_id, status, created_by_user_id) VALUES ('bill-a', 'room-a', 'USD', 100, '2026-06-10', 'placeholder-a', 'published', 'admin');
      INSERT INTO entry_weights (entry_id, membership_id, weight_bps) VALUES ('bill-a', 'placeholder-a', 3333), ('bill-a', 'member-a', 3333), ('bill-a', 'admin-member', 3334);`);
    const result = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.InvalidRequest);
    const members = await list(mockEvent());
    expect(responseData(members).map((member: { id: string }) => member.id)).toContain(
      "placeholder-a",
    );
  });

  it("preserves recurring payers and combines duplicate template shares", async () => {
    await client.exec(`INSERT INTO categories (id, room_id, name, recurring_type) VALUES ('rent', 'room-a', 'Rent', 'recurring');
      INSERT INTO recurring_templates (id, room_id, category_id, currency, amount_minor, paid_by_membership_id, member_snapshot) VALUES ('template-a', 'room-a', 'rent', 'KHR', 120000, 'placeholder-a', '[{"membershipId":"placeholder-a","weightBps":5000},{"membershipId":"member-a","weightBps":5000}]');`);
    const result = await merge(
      mockEvent({
        body: { sourceId: "placeholder-a", targetId: "member-a" },
      }),
    );
    expect(result.status.code).toBe(ApiResponseCode.Success);
    const rows = await templates(mockEvent());
    expect(responseData(rows)[0]).toMatchObject({
      paidByMembershipId: "member-a",
      memberSnapshot: [{ membershipId: "member-a", weightBps: 10_000 }],
    });
  });
});
