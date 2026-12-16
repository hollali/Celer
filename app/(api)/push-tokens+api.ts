import sql from "@/lib/neon";
import { authenticateRequest, unauthorizedResponse } from "@/lib/api-auth";

const MAX_TOKEN_LENGTH = 512;

export async function POST(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const platform = typeof body.platform === "string" ? body.platform.slice(0, 20) : "unknown";

    if (!token || token.length > MAX_TOKEN_LENGTH) {
      return Response.json({ error: "Invalid push token" }, { status: 400 });
    }

    await sql`
      INSERT INTO push_tokens (user_id, token, platform)
      VALUES (${user.dbUserId}, ${token}, ${platform})
      ON CONFLICT (token) DO UPDATE
        SET user_id = ${user.dbUserId}, platform = ${platform}, updated_at = NOW()
    `;

    return Response.json({ data: { registered: true } }, { status: 201 });
  } catch (err) {
    console.error("POST /push-tokens error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json().catch(() => ({}));
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) {
      return Response.json({ error: "Missing token" }, { status: 400 });
    }

    await sql`
      DELETE FROM push_tokens WHERE token = ${token} AND user_id = ${user.dbUserId}
    `;

    return Response.json({ data: { removed: true } }, { status: 200 });
  } catch (err) {
    console.error("DELETE /push-tokens error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
