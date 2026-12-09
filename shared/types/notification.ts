export const NOTIFICATION_TYPES = [
  "bill_published",
  "bill_cleared",
  "undo_requested",
  "undo_approved",
  "undo_declined",
  "recurring_posted",
  "month_closed",
  "month_reopened",
  "member_joined",
  "role_changed",
  "food_pick_spun",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_PREFERENCE_KEYS = [
  "bills",
  "requests",
  "roomActivity",
  "foodPick",
] as const;

export type NotificationPreferenceKey = (typeof NOTIFICATION_PREFERENCE_KEYS)[number];

export interface NotificationPreferences {
  bills: boolean;
  requests: boolean;
  roomActivity: boolean;
  foodPick: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  bills: true,
  requests: true,
  roomActivity: true,
  foodPick: true,
};

const PREFERENCE_BY_TYPE: Record<NotificationType, NotificationPreferenceKey> = {
  bill_published: "bills",
  bill_cleared: "bills",
  recurring_posted: "bills",
  undo_requested: "requests",
  undo_approved: "requests",
  undo_declined: "requests",
  month_closed: "roomActivity",
  month_reopened: "roomActivity",
  member_joined: "roomActivity",
  role_changed: "roomActivity",
  food_pick_spun: "foodPick",
};

export function notificationPreferenceKeyForType(
  type: NotificationType,
): NotificationPreferenceKey {
  return PREFERENCE_BY_TYPE[type];
}

export interface NotificationInbox {
  notifications: Array<{
    id: string;
    roomId: string | null;
    roomName: string | null;
    type: NotificationType | string;
    title: string;
    body: string;
    bodyKm: string | null;
    readAt: string | null;
    createdAt: string;
  }>;
  unreadCount: number;
}
