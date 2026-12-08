export interface NotificationInbox {
  notifications: Array<{
    id: string;
    roomId: string | null;
    roomName: string | null;
    type: string;
    title: string;
    body: string;
    bodyKm: string | null;
    readAt: string | null;
    createdAt: string;
  }>;
  unreadCount: number;
}
