import { mockEvent } from "./api-fixtures";
import type { default as UpdateHandler } from "../../server/api/rooms/[id]/entries/[eid]/index.patch";
import type { default as CreateHandler } from "../../server/api/rooms/[id]/entries/index.post";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { monthKey, monthRange } from "../../shared/utils/date";
import { ApiResponseCode } from "../../shared/types/response";

const mocks = vi.hoisted(() => ({
  category: vi.fn(),
  duplicate:
    vi.fn<(config: { where: DuplicateCondition }) => Promise<{ id: string } | undefined>>(),
  findEntry: vi.fn<() => Promise<EntryFixture>>(),
  findWeights: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("../../server/utils/db-transaction", () => ({
  withDbTransaction: <Result>(callback: (tx: unknown) => Result) =>
    callback({
      update: mocks.update,
      insert: mocks.insert,
      select: () => ({
        from: () => ({
          leftJoin: () => ({ where: async () => [] }),
          where: () => ({
            for: async () => [await mocks.findEntry()],
          }),
        }),
      }),
      query: { entryWeights: { findMany: mocks.findWeights } },
    }),
}));

vi.mock("@nuxthub/db", () => ({
  db: {
    query: {
      categories: { findFirst: mocks.category },
      entries: { findFirst: mocks.duplicate },
    },
    update: mocks.update,
    insert: mocks.insert,
  },
  schema: {
    entries: { id: "id" },
    entryWeights: {},
    roomMemberships: {
      id: "id",
      roomId: "room_id",
      userId: "user_id",
      nickname: "nickname",
      isActive: "is_active",
    },
  },
}));

vi.mock("#auth/schema", () => ({
  user: { id: "id", name: "name" },
}));

vi.mock("../../server/utils/notifications", () => ({
  recordNotifications: vi.fn(),
  sendNotificationPush: vi.fn(),
}));

let update: typeof UpdateHandler;
let create: typeof CreateHandler;
type EntryFixture = typeof entry & { templateId?: string; clearedAt?: Date | null };
type DuplicateCondition = (
  columns: { roomId: string; categoryId: string; id: string; date: string },
  operators: {
    eq: (column: string, value: unknown) => Array<unknown>;
    ne: (column: string, value: unknown) => Array<unknown>;
    gte: (column: string, value: Date) => Array<unknown>;
    lt: (column: string, value: Date) => Array<unknown>;
    and: (...conditions: Array<unknown>) => Array<unknown>;
  },
) => Array<unknown>;

const entry = {
  id: "entry-a",
  categoryId: "food",
  amountMinor: 500,
  date: new Date("2026-06-10T00:00:00Z"),
  status: "published",
};

beforeAll(async () => {
  vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
  vi.stubGlobal("getRoomId", () => "room-a");
  vi.stubGlobal("getEntryId", () => "entry-a");
  vi.stubGlobal("requireRoomContext", async () => ({
    userId: "user-a",
    room: { id: "room-a", name: "Home" },
  }));
  vi.stubGlobal("formatMoney", () => "$5.00");
  vi.stubGlobal(
    "readValidatedBody",
    <Result>(event: { body: unknown }, parse: (body: unknown) => Result) => parse(event.body),
  );
  vi.stubGlobal("findRoomEntry", mocks.findEntry);
  vi.stubGlobal("lockRoomEntry", () => mocks.findEntry());
  vi.stubGlobal("clearedEntryResponse", () => ({
    status: { code: ApiResponseCode.InvalidRequest },
  }));
  vi.stubGlobal("findEntryWeights", async () => []);
  vi.stubGlobal("replaceEntryWeights", async () => {});
  vi.stubGlobal("canMutateEntry", () => true);
  vi.stubGlobal("closedMonthResponse", async () => null);
  vi.stubGlobal("areActiveAttendees", async () => true);
  vi.stubGlobal("newId", () => "new-entry");
  vi.stubGlobal("BPS_TOTAL", 10_000);
  vi.stubGlobal("monthKey", monthKey);
  vi.stubGlobal("monthRange", monthRange);
  vi.stubGlobal("ApiResponseCode", ApiResponseCode);
  vi.stubGlobal("createResponse", (status: unknown, data?: unknown) => ({ status, data }));
  update = (await import("../../server/api/rooms/[id]/entries/[eid]/index.patch")).default;
  create = (await import("../../server/api/rooms/[id]/entries/index.post")).default;
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findEntry.mockResolvedValue(entry);
  mocks.findWeights.mockResolvedValue([]);
  mocks.category.mockResolvedValue({ recurringType: "unlimited" });
  mocks.duplicate.mockResolvedValue(undefined);
  mocks.update.mockReturnValue({ set: () => ({ where: vi.fn().mockResolvedValue(undefined) }) });
  mocks.insert.mockReturnValue({ values: vi.fn().mockResolvedValue(undefined) });
});

type EntryShare = { membershipId: string; weightBps: number; shareMinor?: number };

function edit(body: {
  categoryId?: string;
  notes?: string;
  amountMinor?: number;
  date?: string;
  weights?: Array<EntryShare>;
}) {
  return update(mockEvent({ body }));
}

function add(
  categoryId: string,
  weights: Array<{ membershipId: string; weightBps: number; shareMinor?: number }> = [
    { membershipId: "member-a", weightBps: 10_000 },
  ],
) {
  return create(
    mockEvent({
      body: {
        categoryId,
        currency: "USD",
        amountMinor: 500,
        date: "2026-06-10T00:00:00Z",
        paidByMembershipId: "member-a",
        weights,
      },
    }),
  );
}

describe("bill share amounts", () => {
  const weights = [
    { membershipId: "member-a", weightBps: 8000, shareMinor: 400 },
    { membershipId: "member-b", weightBps: 2000, shareMinor: 100 },
  ] satisfies [EntryShare, EntryShare];

  it("accepts exact shares matching the bill and rejects a different total", async () => {
    expect((await add("food", weights)).status.code).toBe(ApiResponseCode.Success);
    const mismatched = [{ ...weights[0], shareMinor: 399 }, weights[1]];
    expect((await add("food", mismatched)).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect((await edit({ weights: mismatched })).status.code).toBe(ApiResponseCode.InvalidRequest);
  });

  it("requires rebalancing exact shares when the total changes", async () => {
    mocks.findWeights.mockResolvedValue(weights);
    expect((await edit({ amountMinor: 600 })).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(
      (
        await edit({
          amountMinor: 600,
          weights: [{ ...weights[0], shareMinor: 500 }, weights[1]],
        })
      ).status.code,
    ).toBe(ApiResponseCode.Success);
  });

  it("protects a cleared bill from split and metadata edits", async () => {
    mocks.findEntry.mockResolvedValue({ ...entry, clearedAt: new Date() });
    expect((await edit({ notes: "updated" })).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect((await edit({ weights })).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("entry category rules", () => {
  it("rejects a change to a recurring category", async () => {
    mocks.category.mockResolvedValue({ recurringType: "recurring" });
    const response = await edit({ categoryId: "rent" });
    expect(response.status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("allows an existing recurring entry to retain its category", async () => {
    mocks.findEntry.mockResolvedValue({ ...entry, categoryId: "rent", templateId: "template-a" });
    mocks.category.mockResolvedValue({ recurringType: "recurring" });
    expect((await edit({ categoryId: "rent", amountMinor: 1000 })).status.code).toBe(
      ApiResponseCode.Success,
    );
  });

  it("rejects duplicate once-per-month categories, including after changing date", async () => {
    mocks.category.mockResolvedValue({ recurringType: "once" });
    mocks.duplicate.mockResolvedValue({ id: "entry-b" });
    const response = await edit({ categoryId: "utilities", date: "2026-07-01T00:00:00Z" });
    expect(response.status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.update).not.toHaveBeenCalled();
    const where = mocks.duplicate.mock.calls[0]?.[0].where;
    if (!where) {
      throw new Error("Expected a duplicate-entry query");
    }
    const operators = {
      eq: (column: string, value: unknown) => ["eq", column, value],
      ne: (column: string, value: unknown) => ["ne", column, value],
      gte: (column: string, value: Date) => ["gte", column, value.toISOString()],
      lt: (column: string, value: Date) => ["lt", column, value.toISOString()],
      and: (...conditions: Array<unknown>) => conditions,
    };
    expect(
      where({ roomId: "room", categoryId: "category", id: "id", date: "date" }, operators),
    ).toEqual([
      ["eq", "room", "room-a"],
      ["eq", "category", "utilities"],
      ["ne", "id", "entry-a"],
      ["gte", "date", "2026-06-30T17:00:00.000Z"],
      ["lt", "date", "2026-07-31T17:00:00.000Z"],
    ]);
  });

  it("allows a once-per-month category when no other entry uses it", async () => {
    mocks.category.mockResolvedValue({ recurringType: "once" });
    expect((await edit({ categoryId: "utilities" })).status.code).toBe(ApiResponseCode.Success);
  });

  it("checks the current category when only the date changes", async () => {
    mocks.findEntry.mockResolvedValue({ ...entry, categoryId: "utilities" });
    mocks.category.mockResolvedValue({ recurringType: "once" });
    mocks.duplicate.mockResolvedValue({ id: "entry-b" });
    expect((await edit({ date: "2026-07-01T00:00:00Z" })).status.code).toBe(
      ApiResponseCode.InvalidRequest,
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects creating a second once-per-month entry", async () => {
    mocks.category.mockResolvedValue({ recurringType: "once" });
    mocks.duplicate.mockResolvedValue({ id: "entry-b" });
    expect((await add("utilities")).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("rejects categories outside the room on create and edit", async () => {
    mocks.category.mockResolvedValue(undefined);
    expect((await edit({ categoryId: "other-room" })).status.code).toBe(
      ApiResponseCode.InvalidRequest,
    );
    expect((await add("other-room")).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("rejects manually creating entries in recurring categories", async () => {
    mocks.category.mockResolvedValue({ recurringType: "recurring" });
    expect((await add("rent")).status.code).toBe(ApiResponseCode.InvalidRequest);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
