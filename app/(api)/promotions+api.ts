import sql from "@/lib/neon";
import { authenticateRequest, unauthorizedResponse } from "@/lib/api-auth";

export async function GET(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");

    if (code) {
      const result = await sql`
        SELECT * FROM promotions
        WHERE code = ${code.toUpperCase()} AND is_active = TRUE AND expires_at > NOW()
          AND (max_uses = -1 OR current_uses < max_uses)
        LIMIT 1
      `;
      if (result.length === 0) {
        return Response.json({ error: "Invalid or expired promo code" }, { status: 404 });
      }
      return Response.json({ data: result[0] }, { status: 200 });
    }

    const promos = await sql`
      SELECT * FROM promotions
      WHERE is_active = TRUE AND expires_at > NOW()
        AND (max_uses = -1 OR current_uses < max_uses)
      ORDER BY created_at DESC
      LIMIT 20
    `;

    return Response.json({ data: promos }, { status: 200 });
  } catch (err) {
    console.error("GET /promotions error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json();
    const { code, ride_id } = body;

    if (!code) {
      return Response.json({ error: "Missing promo code" }, { status: 400 });
    }

    const promo = await sql`
      SELECT * FROM promotions
      WHERE code = ${code.toUpperCase()} AND is_active = TRUE AND expires_at > NOW()
        AND (max_uses = -1 OR current_uses < max_uses)
      LIMIT 1
    `;

    if (promo.length === 0) {
      return Response.json({ error: "Invalid or expired promo code" }, { status: 404 });
    }

    // Without a ride this is just a validation check; don't consume uses.
    if (!ride_id) {
      return Response.json({ data: { ...promo[0], discount: 0 } }, { status: 200 });
    }

    const ride = await sql`
      SELECT fare_price, ride_status, payment_status, promo_code
      FROM rides WHERE ride_id = ${ride_id} AND user_id = ${user.dbUserId} LIMIT 1
    `;
    if (ride.length === 0) {
      return Response.json({ error: "Ride not found" }, { status: 404 });
    }
    if (ride[0].ride_status !== "completed") {
      return Response.json(
        { error: "You can apply a promo after the ride is completed" },
        { status: 400 },
      );
    }
    if (ride[0].payment_status !== "pending") {
      return Response.json({ error: "This ride is already paid" }, { status: 400 });
    }
    if (ride[0].promo_code) {
      return Response.json({ error: "A promo is already applied to this ride" }, { status: 409 });
    }

    const fare = Number(ride[0].fare_price);
    if (fare < promo[0].min_fare) {
      return Response.json({ error: "Minimum fare not met" }, { status: 400 });
    }

    const discount =
      promo[0].discount_type === "percent"
        ? Math.round(fare * (promo[0].discount_value / 100) * 100) / 100
        : Math.min(promo[0].discount_value, fare);
    const finalFare = Math.max(Math.round((fare - discount) * 100) / 100, 0);

    const updated = await sql`
      UPDATE rides SET fare_price = ${finalFare}, promo_code = ${promo[0].code}
      WHERE ride_id = ${ride_id} AND user_id = ${user.dbUserId} AND promo_code IS NULL
      RETURNING fare_price
    `;
    if (updated.length === 0) {
      return Response.json({ error: "A promo is already applied to this ride" }, { status: 409 });
    }

    await sql`
      UPDATE promotions SET current_uses = current_uses + 1 WHERE id = ${promo[0].id}
    `;

    return Response.json(
      { data: { ...promo[0], discount, final_fare: updated[0].fare_price } },
      { status: 200 },
    );
  } catch (err) {
    console.error("POST /promotions error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
