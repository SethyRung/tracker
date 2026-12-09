import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NOTIFICATION_TYPES,
  notificationPreferenceKeyForType,
} from "../../shared/types/notification";
import { withDbTransaction } from "../../server/utils/db-transaction";
import { recordNotifications } from "../../server/utils/notifications";

interface DatabaseMocks {
  db: unknown;
  schema: unknown;
}

const context = vi.hoisted<DatabaseMocks>(() => ({
  db: null,
  schema: null,
}));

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

vi.mock("../../server/utils/onesignal", () => ({
  sendPushNotification: vi.fn(),
}));

let client: PGlite;

beforeAll(async () => {
  client = new PGlite();
  const migrationDir = "server/db/migrations/postgresql";
  const migrations = (await readdir(migrationDir)).filter((file) => file.endsWith(".sql")).sort();
  for (const migration of migrations) {
    if (migration === "0007_crazy_gideon.sql") {
      await client.exec(`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES
        ('u-owner', 'Alice', 'alice@example.com', true, now(), now()),
        ('u-muted', 'Muted', 'muted@example.com', true, now(), now()),
        ('u-disabled', 'Disabled', 'disabled@example.com', true, now(), now()),
        ('u-enabled', 'Enabled', 'enabled@example.com', true, now(), now()),
        ('u-default', 'Default', 'default@example.com', true, now(), now());`);
    }
    await client.exec(await readFile(`${migrationDir}/${migration}`, "utf8"));
  }

  await client.exec(
    `INSERT INTO rooms (id, name, created_by_user_id) VALUES ('room-1', 'Home', 'u-owner');`,
  );

  const schema = await import("../../server/db/schema");
  context.schema = schema;
  context.db = drizzle(client, { schema, casing: "snake_case" });
});

afterAll(async () => {
  await client.close();
});

beforeEach(async () => {
  await client.exec(`
    DELETE FROM notifications;
    DELETE FROM notification_preferences;
    DELETE FROM room_memberships WHERE room_id = 'room-1';
    INSERT INTO room_memberships (id, room_id, user_id, role, is_active, notifications_muted) VALUES
      ('m-owner', 'room-1', 'u-owner', 'owner', true, false),
      ('m-muted', 'room-1', 'u-muted', 'member', true, true),
      ('m-disabled', 'room-1', 'u-disabled', 'member', true, false),
      ('m-enabled', 'room-1', 'u-enabled', 'member', true, false),
      ('m-default', 'room-1', 'u-default', 'member', true, false);
    INSERT INTO notification_preferences (user_id, bills, requests, room_activity, food_pick) VALUES
      ('u-disabled', true, true, false, true),
      ('u-enabled', true, true, true, true);
  `);
});

describe("notifications", () => {
  it("maps every notification type to a preference key", () => {
    expect(NOTIFICATION_TYPES.map(notificationPreferenceKeyForType)).toEqual([
      "bills",
      "bills",
      "requests",
      "requests",
      "requests",
      "bills",
      "roomActivity",
      "roomActivity",
      "roomActivity",
      "roomActivity",
      "foodPick",
    ]);
  });

  it("filters out muted room members and users with disabled preferences", async () => {
    const result = await withDbTransaction((tx) =>
      recordNotifications(tx, {
        userIds: ["u-muted", "u-disabled", "u-enabled", "u-default", "u-enabled"],
        roomId: "room-1",
        type: "month_closed",
        title: "Home",
        details: { actor: "Alice", month: "2026-12" },
      }),
    );

    expect(result?.externalUserIds).toEqual(["u-enabled", "u-default"]);
    const rows = (
      await client.query<{ user_id: string; body: string; body_km: string }>(
        "SELECT user_id, body, body_km FROM notifications ORDER BY user_id",
      )
    ).rows;
    expect(rows.map((row) => row.user_id)).toEqual(["u-default", "u-enabled"]);
    expect(rows[0]?.body).toBe("Alice closed December 2026.");
    expect(rows[0]?.body_km).toBe("Alice បានបិទខែ ធ្នូ 2026។");
  });

  it("returns undefined and inserts nothing when all recipients opt out", async () => {
    const result = await withDbTransaction((tx) =>
      recordNotifications(tx, {
        userIds: ["u-muted"],
        roomId: "room-1",
        type: "food_pick_spun",
        title: "Home",
        details: { dish: "Lok Lak" },
      }),
    );

    expect(result).toBeUndefined();
    const countRows = (await client.query<{ count: string }>("SELECT COUNT(*) FROM notifications"))
      .rows;
    expect(Number(countRows[0]?.count ?? 0)).toBe(0);
  });

  it("formats recurring, role change, member joined, and food pick messages", async () => {
    await withDbTransaction(async (tx) => {
      await recordNotifications(tx, {
        userIds: ["u-default"],
        roomId: "room-1",
        type: "recurring_posted",
        title: "Home",
        details: { count: 2, month: "2026-12" },
      });
      await recordNotifications(tx, {
        userIds: ["u-default"],
        roomId: "room-1",
        type: "role_changed",
        title: "Home",
        details: { role: "admin" },
      });
      await recordNotifications(tx, {
        userIds: ["u-default"],
        roomId: "room-1",
        type: "member_joined",
        title: "Home",
        details: { member: "Bora" },
      });
      await recordNotifications(tx, {
        userIds: ["u-default"],
        roomId: "room-1",
        type: "food_pick_spun",
        title: "Home",
        details: { dish: "Amok" },
      });
    });

    const rows = (
      await client.query<{ type: string; body: string }>(
        "SELECT type, body FROM notifications ORDER BY id",
      )
    ).rows;
    expect(rows.map((row) => row.body).sort()).toEqual([
      "2 recurring bills posted for December 2026.",
      "Bora joined the room.",
      "Today’s Food Pick is Amok.",
      "Your role is now room admin.",
    ]);
  });
});
