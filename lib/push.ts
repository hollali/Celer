import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/** Shows notifications while the app is in the foreground. */
export function configureNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Requests permission and returns a push token.
 * Prefers an Expo push token; falls back to the native device token when
 * no EAS project id is configured.
 */
export async function getPushToken(): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    const settings = await Notifications.getPermissionsAsync();
    let status = settings.status;
    if (status !== "granted") {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

    if (projectId) {
      return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    }
    return (await Notifications.getDevicePushTokenAsync()).data;
  } catch {
    // Simulators, missing credentials or denied permissions.
    return null;
  }
}

/** Fires a local notification immediately (used for in-app events). */
export async function scheduleLocalNotification(
  title: string,
  body: string,
  data: Record<string, unknown> = {},
) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data },
      trigger: null,
    });
  } catch {
    // Notifications are best-effort.
  }
}
