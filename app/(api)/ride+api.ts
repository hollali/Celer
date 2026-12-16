import sql from "@/lib/neon";
import { authenticateRequest, unauthorizedResponse } from "@/lib/api-auth";
import { notifyUser } from "@/lib/push-server";
import { BASE_FARE, FARE_RATE_PER_KM, FARE_RATE_PER_MINUTE, OSRM_BASE } from "@/constants";

const VALID_PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;
const VALID_RIDE_STATUSES = [
  "requested",
  "accepted",
  "arrived",
  "in_progress",
  "completed",
  "canceled",
] as const;

interface Quote {
  ride_time: number;
  ride_distance: number;
  fare_price: number;
}

/** Server-side fare estimate shared by the quote endpoint and booking. */
async function calculateQuote({
  originLatitude,
  originLongitude,
  destinationLatitude,
  destinationLongitude,
}: {
  originLatitude: number;
  originLongitude: number;
  destinationLatitude: number;
  destinationLongitude: number;
}): Promise<Quote> {
  let rideTime = 10;
  let rideDistance = 5;

  try {
    const osrmUrl = `${OSRM_BASE}/route/v1/driving/${originLongitude},${originLatitude};${destinationLongitude},${destinationLatitude}?overview=false`;
    const osrmRes = await fetch(osrmUrl);
    const osrmData = await osrmRes.json();
    const durationSec = osrmData.routes?.[0]?.duration;
    const distanceMeters = osrmData.routes?.[0]?.distance;

    if (typeof durationSec === "number" && durationSec > 0) {
      rideTime = Math.round(durationSec / 60);
    }
    if (typeof distanceMeters === "number" && distanceMeters > 0) {
      rideDistance = distanceMeters / 1000;
    }
  } catch {
    // Keep the fallback estimates.
  }

  if (rideTime <= 0) rideTime = 1;

  const fare =
    Math.round(
      (BASE_FARE + rideDistance * FARE_RATE_PER_KM + rideTime * FARE_RATE_PER_MINUTE) * 100,
    ) / 100;

  return { ride_time: rideTime, ride_distance: rideDistance, fare_price: fare };
}

export async function GET(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    // Auto-expire pending rides older than 30 minutes.
    // Must be awaited: in serverless runtimes work after the response is lost.
    try {
      await sql`
        UPDATE rides
        SET ride_status = 'canceled', payment_status = 'failed'
        WHERE user_id = ${user.dbUserId}
          AND ride_status = 'requested'
          AND payment_status = 'pending'
          AND created_at < NOW() - INTERVAL '30 minutes'
      `;
    } catch (e) {
      console.error("Auto-expire query failed:", e);
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20")));
    const offset = (page - 1) * limit;
    const status = searchParams.get("status");
    const rideId = searchParams.get("ride_id");

    if (searchParams.get("quote") === "true") {
      const originLatitude = parseFloat(searchParams.get("origin_latitude") || "");
      const originLongitude = parseFloat(searchParams.get("origin_longitude") || "");
      const destinationLatitude = parseFloat(searchParams.get("destination_latitude") || "");
      const destinationLongitude = parseFloat(searchParams.get("destination_longitude") || "");

      if (
        [originLatitude, originLongitude, destinationLatitude, destinationLongitude].some(
          (value) => !isFinite(value),
        ) ||
        Math.abs(originLatitude) > 90 ||
        Math.abs(destinationLatitude) > 90 ||
        Math.abs(originLongitude) > 180 ||
        Math.abs(destinationLongitude) > 180
      ) {
        return Response.json({ error: "Invalid coordinates" }, { status: 400 });
      }

      const quote = await calculateQuote({
        originLatitude,
        originLongitude,
        destinationLatitude,
        destinationLongitude,
      });
      return Response.json({ data: quote }, { status: 200 });
    }

    if (rideId) {
      const rideIdNum = parseInt(rideId, 10);
      if (isNaN(rideIdNum)) {
        return Response.json({ error: "Invalid ride_id" }, { status: 400 });
      }
      const result = await sql`
        SELECT
          rides.*,
          CASE WHEN drivers.id IS NOT NULL THEN
            json_build_object(
              'first_name', drivers.first_name,
              'last_name', drivers.last_name,
              'car_seats', drivers.car_seats,
              'phone', drivers.phone,
              'rating', drivers.rating,
              'vehicle_make', drivers.vehicle_make,
              'vehicle_model', drivers.vehicle_model,
              'vehicle_color', drivers.vehicle_color,
              'vehicle_plate', drivers.vehicle_plate,
              'current_latitude', drivers.current_latitude,
              'current_longitude', drivers.current_longitude
            )
          ELSE NULL END AS driver
        FROM rides
        LEFT JOIN drivers ON rides.driver_id = drivers.id
        WHERE rides.ride_id = ${rideIdNum} AND rides.user_id = ${user.dbUserId}
        LIMIT 1
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not found" }, { status: 404 });
      }
      return Response.json({ data: result[0] }, { status: 200 });
    }

    if (searchParams.get("active") === "true") {
      const active = await sql`
        SELECT
          rides.*,
          CASE WHEN drivers.id IS NOT NULL THEN
            json_build_object(
              'first_name', drivers.first_name,
              'last_name', drivers.last_name,
              'car_seats', drivers.car_seats,
              'phone', drivers.phone,
              'rating', drivers.rating,
              'vehicle_make', drivers.vehicle_make,
              'vehicle_model', drivers.vehicle_model,
              'vehicle_color', drivers.vehicle_color,
              'vehicle_plate', drivers.vehicle_plate,
              'current_latitude', drivers.current_latitude,
              'current_longitude', drivers.current_longitude
            )
          ELSE NULL END AS driver
        FROM rides
        LEFT JOIN drivers ON rides.driver_id = drivers.id
        WHERE rides.user_id = ${user.dbUserId}
          AND rides.ride_status IN ('requested', 'accepted', 'arrived', 'in_progress')
        ORDER BY rides.created_at DESC
        LIMIT 1
      `;
      return Response.json({ data: active[0] || null }, { status: 200 });
    }

    let response;
    if (status && VALID_RIDE_STATUSES.includes(status as (typeof VALID_RIDE_STATUSES)[number])) {
      response = await sql`
        SELECT
          rides.*,
          CASE WHEN drivers.id IS NOT NULL THEN
            json_build_object(
              'first_name', drivers.first_name,
              'last_name', drivers.last_name,
              'car_seats', drivers.car_seats
            )
          ELSE NULL END AS driver
        FROM rides
        LEFT JOIN drivers ON rides.driver_id = drivers.id
        WHERE rides.user_id = ${user.dbUserId} AND rides.ride_status = ${status}
        ORDER BY rides.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `;
    } else {
      response = await sql`
        SELECT
          rides.*,
          CASE WHEN drivers.id IS NOT NULL THEN
            json_build_object(
              'first_name', drivers.first_name,
              'last_name', drivers.last_name,
              'car_seats', drivers.car_seats
            )
          ELSE NULL END AS driver
        FROM rides
        LEFT JOIN drivers ON rides.driver_id = drivers.id
        WHERE rides.user_id = ${user.dbUserId}
        ORDER BY rides.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `;
    }

    const countResult = await sql`
      SELECT COUNT(*)::int as total FROM rides WHERE user_id = ${user.dbUserId}
    `;

    const summaryResult = await sql`
      SELECT
        COALESCE(SUM(fare_price) FILTER (WHERE payment_status = 'paid'), 0)::real AS total_spend,
        COUNT(*) FILTER (
          WHERE ride_status IN ('requested', 'accepted', 'arrived', 'in_progress')
        )::int AS active_count
      FROM rides WHERE user_id = ${user.dbUserId}
    `;

    return Response.json(
      {
        data: response,
        pagination: {
          page,
          limit,
          total: countResult[0]?.total ?? 0,
        },
        summary: summaryResult[0] ?? { total_spend: 0, active_count: 0 },
      },
      { status: 200 },
    );
  } catch (e) {
    console.error("GET /ride error:", e);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json();
    const {
      origin_address,
      destination_address,
      origin_latitude,
      origin_longitude,
      destination_latitude,
      destination_longitude,
    } = body;

    if (
      !origin_address ||
      !destination_address ||
      origin_latitude == null ||
      origin_longitude == null ||
      destination_latitude == null ||
      destination_longitude == null
    ) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (
      Math.abs(origin_latitude) > 90 ||
      Math.abs(origin_longitude) > 180 ||
      Math.abs(destination_latitude) > 90 ||
      Math.abs(destination_longitude) > 180
    ) {
      return Response.json({ error: "Invalid coordinates" }, { status: 400 });
    }

    // Expire stale requests so they don't block a new booking.
    await sql`
      UPDATE rides
      SET ride_status = 'canceled', payment_status = 'failed'
      WHERE user_id = ${user.dbUserId}
        AND ride_status = 'requested'
        AND created_at < NOW() - INTERVAL '30 minutes'
    `;

    // One active ride per rider.
    const activeRide = await sql`
      SELECT ride_id FROM rides
      WHERE user_id = ${user.dbUserId}
        AND ride_status IN ('requested', 'accepted', 'arrived', 'in_progress')
      LIMIT 1
    `;
    if (activeRide.length > 0) {
      return Response.json(
        { error: "You already have an active ride", ride_id: activeRide[0].ride_id },
        { status: 409 },
      );
    }

    const { ride_time, fare_price: serverPrice } = await calculateQuote({
      originLatitude: origin_latitude,
      originLongitude: origin_longitude,
      destinationLatitude: destination_latitude,
      destinationLongitude: destination_longitude,
    });

    const response = await sql`
      INSERT INTO rides (
        origin_address, destination_address,
        origin_latitude, origin_longitude,
        destination_latitude, destination_longitude,
        ride_time, fare_price, ride_status, payment_status,
        driver_id, user_id
      ) VALUES (
        ${origin_address}, ${destination_address},
        ${origin_latitude}, ${origin_longitude},
        ${destination_latitude}, ${destination_longitude},
        ${ride_time}, ${serverPrice}, ${"requested"}, ${"pending"},
        ${null}, ${user.dbUserId}
      )
      RETURNING *
    `;

    return Response.json({ data: response }, { status: 201 });
  } catch (e) {
    console.error("POST /ride error:", e);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json();
    const { ride_id, payment_status } = body;

    if (!ride_id) {
      return Response.json({ error: "Missing ride_id" }, { status: 400 });
    }

    // Riders may only settle payment. Ride status is owned by the driver flow.
    if (payment_status !== "paid") {
      return Response.json({ error: "Only marking a ride as paid is supported" }, { status: 400 });
    }

    if (!VALID_PAYMENT_STATUSES.includes(payment_status)) {
      return Response.json({ error: "Invalid payment_status" }, { status: 400 });
    }

    const response = await sql`
      UPDATE rides SET payment_status = 'paid'
      WHERE ride_id = ${ride_id} AND user_id = ${user.dbUserId}
        AND ride_status = 'completed' AND payment_status = 'pending'
      RETURNING *
    `;

    if (response.length === 0) {
      return Response.json({ error: "Ride is not completed or is already paid" }, { status: 409 });
    }

    return Response.json({ data: response }, { status: 200 });
  } catch (e) {
    console.log("PATCH /ride error:", e);
    return Response.json(
      { error: "Internal Server Error", details: (e as Error).message },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const rideId = searchParams.get("ride_id");

    if (!rideId) {
      return Response.json({ error: "Missing ride_id" }, { status: 400 });
    }
    const rideIdNum = parseInt(rideId, 10);
    if (isNaN(rideIdNum)) {
      return Response.json({ error: "Invalid ride_id" }, { status: 400 });
    }

    const result = await sql`
      UPDATE rides
      SET ride_status = 'canceled', cancelled_at = NOW()
      WHERE ride_id = ${rideIdNum} AND user_id = ${user.dbUserId}
        AND ride_status IN ('requested', 'accepted', 'arrived')
      RETURNING ride_id, driver_id
    `;

    if (result.length === 0) {
      return Response.json({ error: "Ride not found or cannot be canceled" }, { status: 404 });
    }

    // Let the assigned driver know the trip is off.
    if (result[0].driver_id) {
      const driverUser = await sql`
        SELECT u.id FROM drivers d
        JOIN users u ON u.clerk_id = d.clerk_id
        WHERE d.id = ${result[0].driver_id}
        LIMIT 1
      `;
      if (driverUser[0]?.id) {
        await notifyUser(
          driverUser[0].id,
          "Ride canceled",
          "The rider canceled the ride. You're free for new requests.",
          "ride",
          { ride_id: result[0].ride_id },
        );
      }
    }

    return Response.json({ data: { canceled: true, ride_id: result[0].ride_id } }, { status: 200 });
  } catch (e) {
    console.error("DELETE /ride error:", e);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
