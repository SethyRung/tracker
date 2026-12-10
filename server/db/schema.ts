import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { user } from "#auth/schema";
import { CATEGORY_RECURRING_TYPES, ROOM_ROLES } from "../../shared/types/room";
import { NOTIFICATION_TYPES } from "../../shared/types/notification";
import type { BillShare } from "../../shared/types/weight";
import type { FoodPickDishSnapshot } from "../../shared/utils/food-pick";

export const rooms = pgTable(
  "rooms",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    usdEnabled: boolean("usd_enabled").notNull().default(true),
    khrEnabled: boolean("khr_enabled").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    deletedAt: timestamp("deleted_at"),
    deletedByUserId: text("deleted_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
  },
  (t) => [index("rooms_deleted_at_idx").on(t.deletedAt)],
);

export const roomMemberships = pgTable(
  "room_memberships",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ROOM_ROLES }).notNull().default("member"),
    nickname: text("nickname"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    avatarUrl: text("avatar_url"),
    color: text("color"),
    sharePercentBps: integer("share_percent_bps").notNull().default(0),
    joinedAt: timestamp("joined_at").notNull().defaultNow(),
    leftAt: timestamp("left_at"),
    isActive: boolean("is_active").notNull().default(true),
    notificationsMuted: boolean("notifications_muted").notNull().default(false),
  },
  (t) => [
    uniqueIndex("room_memberships_active_user_unique")
      .on(t.roomId, t.userId)
      .where(sql`${t.isActive} = true AND ${t.userId} IS NOT NULL`),
    uniqueIndex("room_memberships_owner_unique")
      .on(t.roomId)
      .where(sql`${t.role} = 'owner'`),
    check(
      "room_memberships_owner_has_account",
      sql`${t.role} <> 'owner' OR ${t.userId} IS NOT NULL`,
    ),
  ],
);

export const roomMemberKhqrs = pgTable("room_member_khqrs", {
  membershipId: text("membership_id")
    .primaryKey()
    .references(() => roomMemberships.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  image: customType<{ data: Buffer; driverData: Uint8Array | string }>({
    dataType: () => "bytea",
    fromDriver: (image) =>
      typeof image === "string" ? Buffer.from(image.slice(2), "hex") : Buffer.from(image),
  })("image").notNull(),
});

export const memberMerges = pgTable("member_merges", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  sourceMembershipId: text("source_membership_id")
    .notNull()
    .references(() => roomMemberships.id, { onDelete: "cascade" }),
  targetMembershipId: text("target_membership_id")
    .notNull()
    .references(() => roomMemberships.id, { onDelete: "cascade" }),
  mergedByUserId: text("merged_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  recurringType: text("recurring_type", { enum: CATEGORY_RECURRING_TYPES })
    .notNull()
    .default("unlimited"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inviteLinks = pgTable("invite_links", {
  tokenHash: text("token_hash").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  createdByMembershipId: text("created_by_membership_id")
    .notNull()
    .references(() => roomMemberships.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  usedByMembershipId: text("used_by_membership_id").references(() => roomMemberships.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const entries = pgTable("entries", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
  currency: text("currency", { enum: ["USD", "KHR"] }).notNull(),
  amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  date: timestamp("date").notNull(),
  paidByMembershipId: text("paid_by_membership_id")
    .notNull()
    .references(() => roomMemberships.id, { onDelete: "restrict" }),
  notes: text("notes"),
  splitEqually: boolean("split_equally").notNull().default(false),
  status: text("status", { enum: ["draft", "published"] })
    .notNull()
    .default("draft"),
  clearedAt: timestamp("cleared_at"),
  clearUndoRequestedAt: timestamp("clear_undo_requested_at"),
  templateId: text("template_id").references(() => recurringTemplates.id, {
    onDelete: "set null",
  }),
  createdByUserId: text("created_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const entryWeights = pgTable(
  "entry_weights",
  {
    entryId: text("entry_id")
      .notNull()
      .references(() => entries.id, { onDelete: "cascade" }),
    membershipId: text("membership_id")
      .notNull()
      .references(() => roomMemberships.id, { onDelete: "cascade" }),
    weightBps: integer("weight_bps").notNull(),
    shareMinor: bigint("share_minor", { mode: "number" }),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.membershipId] })],
);

export const recurringTemplates = pgTable("recurring_templates", {
  id: text("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" }),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  currency: text("currency", { enum: ["USD", "KHR"] }).notNull(),
  amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  dayOfMonth: integer("day_of_month").notNull().default(1),
  isActive: boolean("is_active").notNull().default(true),
  // Who actually fronts this recurring expense. Nullable: when unset the
  // materializer falls back to the longest-tenured active member (the
  // behaviour from before this column existed).
  paidByMembershipId: text("paid_by_membership_id").references(() => roomMemberships.id, {
    onDelete: "set null",
  }),
  memberSnapshot: jsonb("member_snapshot").$type<Array<BillShare>>().notNull(),
  splitEqually: boolean("split_equally").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const monthSnapshots = pgTable(
  "month_snapshots",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    yyyymm: text("yyyymm").notNull(),
    status: text("status", { enum: ["open", "closed"] })
      .notNull()
      .default("open"),
    closedAt: timestamp("closed_at"),
    closedByUserId: text("closed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [unique("month_snapshots_room_yyyymm_unique").on(t.roomId, t.yyyymm)],
);

export const foodPickDishes = pgTable(
  "food_pick_dishes",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("food_pick_dishes_room_id_idx").on(t.roomId)],
);

export const foodPickSpins = pgTable(
  "food_pick_spins",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    dateKey: text("date_key").notNull(),
    winningDishId: text("winning_dish_id"),
    winningDishName: text("winning_dish_name").notNull(),
    winningIndex: integer("winning_index").notNull(),
    dishesSnapshot: jsonb("dishes_snapshot").$type<Array<FoodPickDishSnapshot>>().notNull(),
    startedAt: timestamp("started_at").notNull(),
    durationMs: integer("duration_ms").notNull(),
    spunByUserId: text("spun_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("food_pick_spins_room_date_idx").on(t.roomId, t.dateKey)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    roomId: text("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    type: text("type", {
      enum: NOTIFICATION_TYPES,
    }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    bodyKm: text("body_km"),
    url: text("url"),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_user_read_idx").on(t.userId, t.readAt),
  ],
);

export const notificationPreferences = pgTable("notification_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  bills: boolean("bills").notNull().default(true),
  requests: boolean("requests").notNull().default(true),
  roomActivity: boolean("room_activity").notNull().default(true),
  foodPick: boolean("food_pick").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
