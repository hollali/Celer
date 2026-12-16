import { useAuth } from "@clerk/clerk-expo";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { fetchAPI, setAuthToken } from "@/lib/fetch";
import { configureNotifications, getPushToken } from "@/lib/push";

export function TokenSync() {
  const { getToken } = useAuth();
  const pushRegistered = useRef(false);

  useEffect(() => {
    let active = true;
    configureNotifications();

    const syncToken = async () => {
      try {
        const token = await getToken();
        if (active) setAuthToken(token);

        // Register this device for push once per app session.
        if (active && token && !pushRegistered.current) {
          pushRegistered.current = true;
          const pushToken = await getPushToken();
          if (pushToken && active) {
            await fetchAPI(
              "/(api)/push-tokens",
              {
                method: "POST",
                body: JSON.stringify({ token: pushToken, platform: Platform.OS }),
              },
              token,
            ).catch(() => {
              // Registration is best-effort; allow a retry on the next sync.
              pushRegistered.current = false;
            });
          }
        }
      } catch {
        if (active) setAuthToken(null);
      }
    };

    syncToken();
    const interval = setInterval(syncToken, 4 * 60 * 1000);

    return () => {
      active = false;
      clearInterval(interval);
      setAuthToken(null);
    };
  }, [getToken]);

  return null;
}
