import sql from "@/lib/neon";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_TOKEN_REGEX = /^Expo(nent)?PushToken\[.+\]$/;

type NotificationType = "general" | "ride" | "promo" | "safety" | "support";

/** Sends a push notification to every registered device of a user. */
export async function sendPush(
  userId: number,
  title: string,
  body: string,
  data: Record<string, unknown> = {},
) {
  try {
    const rows = await sql`SELECT token FROM push_tokens WHERE user_id = ${userId}`;
    const messages = rows
      .map((row) => row.token as string)
      .filter((token) => EXPO_TOKEN_REGEX.test(token))
      .map((token) => ({ to: token, title, body, data, sound: "default" }));

    if (messages.length === 0) return;

    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });

    if (!response.ok) {
      console.error("Push send failed:", response.status, await response.text());
    }
  } catch (err) {
    console.error("Push send error:", err);
  }
}

/** Stores an in-app notification and mirrors it to push. */
export async function notifyUser(
  userId: number,
  title: string,
  body: string,
  type: NotificationType = "ride",
  data: Record<string, unknown> = {},
) {
  try {
    await sql`
      INSERT INTO notifications (user_id, title, body, type, data)
      VALUES (${userId}, ${title}, ${body}, ${type}, ${JSON.stringify(data)}::jsonb)
    `;
  } catch (err) {
    console.error("Notification insert failed:", err);
  }
  await sendPush(userId, title, body, data);
}
