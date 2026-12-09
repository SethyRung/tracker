import "dayjs/locale/km.js";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { consola } from "consola/basic";
import { schema } from "@nuxthub/db";
import { sendPushNotification } from "./onesignal";
import { newId } from "./room";
import type { Transaction } from "./db-transaction";
import type { NotificationType } from "../../shared/types/notification";
import { notificationPreferenceKeyForType } from "../../shared/types/notification";
import { toDayJS } from "../../shared/utils/date";
import en from "../../i18n/locales/en.json";
import km from "../../i18n/locales/km.json";

export interface NotificationDetails {
  payer?: string;
  amount?: string;
  notes?: string;
  count?: number;
  actor?: string;
  month?: string;
  member?: string;
  role?: "admin" | "member";
  dish?: string;
}

export interface CreateNotificationsParams {
  userIds: Array<string>;
  roomId: string;
  type: NotificationType;
  title: string;
  details?: NotificationDetails;
}

function formatMonthLabel(monthKeyValue: string, locale: "en" | "km"): string {
  try {
    return toDayJS(monthKeyValue, "YYYY-MM").locale(locale).format("MMMM YYYY");
  } catch {
    return monthKeyValue;
  }
}

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replaceAll(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

function localizeNotification(
  type: NotificationType,
  details: NotificationDetails | undefined,
  messages: typeof en | typeof km,
  locale: "en" | "km",
): string {
  const { notifications } = messages;
  if (!details) {
    return notifications.event_titles[type];
  }

  switch (type) {
    case "bill_published":
      return interpolate(notifications.event_details.bill_published, {
        payer: details.payer || notifications.someone,
        amount: details.amount ?? "",
        notes: details.notes ? ` (${details.notes})` : "",
      });
    case "bill_cleared":
      return interpolate(
        notifications.event_details[details.count === 1 ? "bill_cleared_one" : "bill_cleared"],
        {
          payer: details.payer || notifications.someone,
          count: details.count ?? 0,
        },
      );
    case "recurring_posted":
      return interpolate(
        notifications.event_details[
          details.count === 1 ? "recurring_posted_one" : "recurring_posted"
        ],
        {
          count: details.count ?? 0,
          month: details.month ? formatMonthLabel(details.month, locale) : "",
        },
      );
    case "month_closed":
      return interpolate(notifications.event_details.month_closed, {
        actor: details.actor || notifications.someone,
        month: details.month ? formatMonthLabel(details.month, locale) : "",
      });
    case "month_reopened":
      return interpolate(notifications.event_details.month_reopened, {
        actor: details.actor || notifications.someone,
        month: details.month ? formatMonthLabel(details.month, locale) : "",
      });
    case "member_joined":
      return interpolate(notifications.event_details.member_joined, {
        member: details.member || notifications.someone,
      });
    case "role_changed":
      return interpolate(notifications.event_details.role_changed, {
        role: notifications.roles[details.role ?? "member"],
      });
    case "food_pick_spun":
      return interpolate(notifications.event_details.food_pick_spun, {
        dish: details.dish ?? "",
      });
    default:
      return notifications.event_titles[type];
  }
}

export async function findRoomNotificationRecipients(
  tx: Transaction,
  roomId: string,
  excludeUserId?: string,
): Promise<Array<string>> {
  const rows = await tx
    .select({ userId: schema.roomMemberships.userId })
    .from(schema.roomMemberships)
    .where(
      and(
        eq(schema.roomMemberships.roomId, roomId),
        eq(schema.roomMemberships.isActive, true),
        isNotNull(schema.roomMemberships.userId),
      ),
    );

  return rows.flatMap((row) => (row.userId && row.userId !== excludeUserId ? [row.userId] : []));
}

export async function recordNotifications(
  tx: Transaction,
  { userIds, roomId, type, title, details }: CreateNotificationsParams,
) {
  const uniqueUserIds = [...new Set(userIds)];
  if (!uniqueUserIds.length) {
    return;
  }

  const mutedRows = await tx
    .select({ userId: schema.roomMemberships.userId })
    .from(schema.roomMemberships)
    .where(
      and(
        eq(schema.roomMemberships.roomId, roomId),
        eq(schema.roomMemberships.isActive, true),
        eq(schema.roomMemberships.notificationsMuted, true),
        inArray(schema.roomMemberships.userId, uniqueUserIds),
      ),
    );
  const mutedUserIds = new Set(mutedRows.flatMap((row) => (row.userId ? [row.userId] : [])));
  const unmutedUserIds = uniqueUserIds.filter((userId) => !mutedUserIds.has(userId));
  if (!unmutedUserIds.length) {
    return;
  }

  const prefKey = notificationPreferenceKeyForType(type);
  const prefRows = await tx
    .select({
      userId: schema.notificationPreferences.userId,
      enabled: schema.notificationPreferences[prefKey],
    })
    .from(schema.notificationPreferences)
    .where(inArray(schema.notificationPreferences.userId, unmutedUserIds));
  const disabledUserIds = new Set(
    prefRows.filter((row) => row.enabled === false).map((row) => row.userId),
  );
  const eligibleUserIds = unmutedUserIds.filter((userId) => !disabledUserIds.has(userId));
  if (!eligibleUserIds.length) {
    return;
  }

  const body = localizeNotification(type, details, en, "en");
  const bodyKm = localizeNotification(type, details, km, "km");
  const path = `/rooms/${roomId}`;
  await tx.insert(schema.notifications).values(
    eligibleUserIds.map((userId) => ({
      id: newId(),
      userId,
      roomId,
      type,
      title,
      body,
      bodyKm,
      url: path,
    })),
  );

  return { externalUserIds: eligibleUserIds, title, body, path };
}

export async function sendNotificationPush(
  notification: Awaited<ReturnType<typeof recordNotifications>>,
) {
  if (!notification) {
    return;
  }
  const { path, ...message } = notification;
  try {
    const siteUrl = useRuntimeConfig().public.siteUrl?.replace(/\/$/, "");
    await sendPushNotification({
      ...message,
      url: siteUrl ? `${siteUrl}${path}` : undefined,
    });
  } catch (error) {
    consola.error("[notifications] Failed to send push notification", error);
  }
}
