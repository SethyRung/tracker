import { consola } from "consola/basic";

export interface SendPushParams {
  externalUserIds: Array<string>;
  title: string;
  body: string;
  url?: string;
}

interface OneSignalCreateNotificationBody {
  app_id: string;
  target_channel: "push";
  include_aliases: { external_id: Array<string> };
  headings: { en: string };
  contents: { en: string };
  url?: string;
}

interface OneSignalCreateNotificationResponse {
  id?: string;
  errors?: unknown;
}

export async function sendPushNotification({ externalUserIds, title, body, url }: SendPushParams) {
  const config = useRuntimeConfig();
  const appId = config.public.onesignal?.appId?.trim() ?? "";
  const restApiKey = config.onesignal?.restApiKey?.trim() ?? "";

  if (!appId || !restApiKey) {
    consola.warn(
      `[onesignal] NUXT_PUBLIC_ONESIGNAL_APP_ID or NUXT_ONESIGNAL_REST_API_KEY is not set — ` +
        `skipping "${title}" push notification.`,
    );
    return { skipped: true as const, reason: "not_configured" as const };
  }

  const payload: OneSignalCreateNotificationBody = {
    app_id: appId,
    target_channel: "push",
    include_aliases: {
      external_id: externalUserIds,
    },
    headings: { en: title },
    contents: { en: body },
  };
  if (url) {
    payload.url = url;
  }

  const response = await $fetch<OneSignalCreateNotificationResponse>(
    "https://api.onesignal.com/notifications",
    {
      method: "POST",
      headers: {
        Authorization: `Key ${restApiKey}`,
        "Content-Type": "application/json",
      },
      body: payload,
      timeout: 5000,
    },
  );

  return {
    skipped: false as const,
    id: response.id ?? null,
  };
}
