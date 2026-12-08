import { consola } from "consola/basic";
import { schema } from "@nuxthub/db";
import { sendPushNotification } from "./onesignal";
import { newId } from "./room";
import type { Transaction } from "./db-transaction";
import en from "../../i18n/locales/en.json";
import km from "../../i18n/locales/km.json";

export type NotificationType =
  | "bill_published"
  | "bill_cleared"
  | "undo_requested"
  | "undo_approved"
  | "undo_declined";

export interface CreateNotificationsParams {
  userIds: Array<string>;
  roomId: string;
  type: NotificationType;
  title: string;
  details?: { payer?: string; amount?: string; notes?: string; count?: number };
}

export async function recordNotifications(
  tx: Transaction,
  { userIds, roomId, type, title, details }: CreateNotificationsParams,
) {
  const uniqueUserIds = [...new Set(userIds)];
  if (!uniqueUserIds.length) {
    return;
  }

  function localize({ notifications }: typeof en | typeof km) {
    if (!details) {
      return notifications.event_titles[type];
    }
    const template =
      type === "bill_published"
        ? notifications.event_details.bill_published
        : notifications.event_details[details.count === 1 ? "bill_cleared_one" : "bill_cleared"];
    const values = {
      payer: details.payer || notifications.someone,
      amount: details.amount ?? "",
      notes: details.notes ? ` (${details.notes})` : "",
      count: details.count ?? 0,
    };
    return template.replaceAll(/\{(payer|amount|notes|count)\}/g, (_, key: keyof typeof values) =>
      String(values[key]),
    );
  }

  const body = localize(en);
  const bodyKm = localize(km);
  const path = `/rooms/${roomId}`;
  await tx.insert(schema.notifications).values(
    uniqueUserIds.map((userId) => ({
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

  return { externalUserIds: uniqueUserIds, title, body, path };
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
