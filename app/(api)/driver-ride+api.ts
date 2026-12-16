import sql from "@/lib/neon";
import { authenticateRequest, unauthorizedResponse } from "@/lib/api-auth";
import { verifyDriverDocuments } from "@/lib/document-verification";
import { notifyUser } from "@/lib/push-server";

async function findDriverByEmail(email: string) {
  const rows = await sql`
    SELECT id, status, is_available, document_status
    FROM drivers WHERE email = ${email} LIMIT 1
  `;
  return rows[0] || null;
}

export async function GET(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "check_status") {
      const driver = await findDriverByEmail(user.email);
      return Response.json(
        {
          data: driver
            ? {
                exists: true,
                status: driver.status,
                driver_id: driver.id,
                document_status: driver.document_status,
              }
            : { exists: false, status: null, driver_id: null, document_status: null },
        },
        { status: 200 },
      );
    }

    const driver = await findDriverByEmail(user.email);
    if (!driver) {
      return Response.json({ error: "Driver profile not found" }, { status: 404 });
    }

    if (action === "pending" || action === "active" || action === "earnings") {
      if (driver.status !== "approved") {
        return Response.json(
          { error: "Driver account not approved", status: driver.status },
          { status: 403 },
        );
      }
    }

    const driverId = driver.id;

    if (action === "pending") {
      // Offline drivers should not receive requests.
      if (!driver.is_available) {
        return Response.json({ data: [] }, { status: 200 });
      }

      const lat = parseFloat(searchParams.get("lat") || "0");
      const lng = parseFloat(searchParams.get("lng") || "0");
      // Rides this driver declined in this session stay hidden.
      const excludeIds = (searchParams.get("exclude") || "")
        .split(",")
        .map((value) => parseInt(value, 10))
        .filter((value) => !isNaN(value))
        .slice(0, 50);

      let query = sql`
        SELECT
          r.ride_id, r.origin_address, r.destination_address,
          r.fare_price, r.ride_time, r.ride_status, r.created_at,
          json_build_object('name', u.name) AS user
        FROM rides r
        JOIN users u ON r.user_id = u.id
        WHERE r.ride_status = 'requested'
          AND r.created_at > NOW() - INTERVAL '30 minutes'
          AND (r.driver_id IS NULL OR r.driver_id = ${driverId})
          AND NOT (r.ride_id = ANY(${excludeIds}::int[]))
          AND NOT (${driverId} = ANY(COALESCE(r.excluded_driver_ids, '{}')))
        ORDER BY r.created_at DESC
        LIMIT 20
      `;

      if (lat !== 0 && lng !== 0) {
        query = sql`
          SELECT
            r.ride_id, r.origin_address, r.destination_address,
            r.origin_latitude, r.origin_longitude,
            r.fare_price, r.ride_time, r.ride_status, r.created_at,
            json_build_object('name', u.name) AS user
          FROM rides r
          JOIN users u ON r.user_id = u.id
          WHERE r.ride_status = 'requested'
            AND r.created_at > NOW() - INTERVAL '30 minutes'
            AND (r.driver_id IS NULL OR r.driver_id = ${driverId})
            AND NOT (r.ride_id = ANY(${excludeIds}::int[]))
            AND NOT (${driverId} = ANY(COALESCE(r.excluded_driver_ids, '{}')))
            AND ST_DWithin(
              ST_MakePoint(r.origin_longitude, r.origin_latitude)::geography,
              ST_MakePoint(${lng}, ${lat})::geography,
              15000
            )
          ORDER BY r.created_at DESC
          LIMIT 20
        `;
      }

      const rides = await query;
      return Response.json({ data: rides }, { status: 200 });
    }

    if (action === "active") {
      const rides = await sql`
        SELECT
          r.ride_id, r.origin_address, r.destination_address,
          r.origin_latitude, r.origin_longitude,
          r.destination_latitude, r.destination_longitude,
          r.fare_price, r.ride_time, r.ride_status, r.created_at,
          json_build_object('name', u.name, 'phone', u.phone) AS user
        FROM rides r
        JOIN users u ON r.user_id = u.id
        WHERE r.driver_id = ${driverId}
          AND r.ride_status IN ('accepted', 'arrived', 'in_progress')
        ORDER BY r.created_at DESC
        LIMIT 1
      `;
      return Response.json({ data: rides[0] || null }, { status: 200 });
    }

    if (action === "earnings") {
      const totalResult = await sql`
        SELECT COALESCE(SUM(fare_price), 0)::real AS total_earnings,
               COUNT(*)::int AS total_rides
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
      `;
      const todayResult = await sql`
        SELECT COALESCE(SUM(fare_price), 0)::real AS today_earnings,
               COUNT(*)::int AS today_rides
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
          AND completed_at >= CURRENT_DATE
      `;
      const weekResult = await sql`
        SELECT COALESCE(SUM(fare_price), 0)::real AS week_earnings,
               COUNT(*)::int AS week_rides
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
          AND completed_at >= DATE_TRUNC('week', NOW())
      `;
      const monthResult = await sql`
        SELECT COALESCE(SUM(fare_price), 0)::real AS month_earnings
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
          AND completed_at >= DATE_TRUNC('month', NOW())
      `;
      const pendingResult = await sql`
        SELECT COALESCE(SUM(fare_price), 0)::real AS pending_earnings,
               COUNT(*)::int AS pending_rides
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
          AND payment_status = 'pending'
      `;
      const dailyResult = await sql`
        SELECT
          d::date AS day,
          COALESCE(SUM(r.fare_price), 0)::real AS earnings,
          COUNT(r.ride_id)::int AS rides
        FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') d
        LEFT JOIN rides r
          ON r.driver_id = ${driverId}
          AND r.ride_status = 'completed'
          AND DATE(r.completed_at) = d::date
        GROUP BY d
        ORDER BY d
      `;
      const recentRides = await sql`
        SELECT ride_id, origin_address, destination_address, fare_price, completed_at, payment_status
        FROM rides
        WHERE driver_id = ${driverId} AND ride_status = 'completed'
        ORDER BY completed_at DESC
        LIMIT 10
      `;

      return Response.json(
        {
          data: {
            total_earnings: totalResult[0]?.total_earnings || 0,
            total_rides: totalResult[0]?.total_rides || 0,
            today_earnings: todayResult[0]?.today_earnings || 0,
            today_rides: todayResult[0]?.today_rides || 0,
            week_earnings: weekResult[0]?.week_earnings || 0,
            week_rides: weekResult[0]?.week_rides || 0,
            month_earnings: monthResult[0]?.month_earnings || 0,
            pending_earnings: pendingResult[0]?.pending_earnings || 0,
            pending_rides: pendingResult[0]?.pending_rides || 0,
            daily: dailyResult,
            recent_rides: recentRides,
          },
        },
        { status: 200 },
      );
    }

    if (action === "profile") {
      const driverData = await sql`
        SELECT id, first_name, last_name, profile_image_url, car_image_url,
               car_seats, rating, is_available, phone, email, vehicle_type,
               license_number, status, vehicle_make, vehicle_model, vehicle_year,
               vehicle_color, vehicle_plate, submitted_at, approved_at
        FROM drivers WHERE id = ${driverId} LIMIT 1
      `;
      return Response.json({ data: driverData[0] || null }, { status: 200 });
    }

    return Response.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("GET /driver-ride error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticateRequest(request);
    if (!user?.dbUserId) return unauthorizedResponse();

    const body = await request.json();
    const { action } = body;

    if (action === "register_driver") {
      const {
        first_name,
        last_name,
        phone,
        email,
        vehicle_type,
        vehicle_make,
        vehicle_model,
        vehicle_year,
        vehicle_color,
        vehicle_plate,
        car_seats,
        license_number,
        documents,
      } = body;

      if (
        !first_name ||
        !last_name ||
        !phone ||
        !email ||
        !vehicle_make ||
        !vehicle_model ||
        !vehicle_plate ||
        !license_number
      ) {
        return Response.json({ error: "Missing required fields" }, { status: 400 });
      }

      const existing = await findDriverByEmail(email);
      if (existing) {
        return Response.json(
          { error: "A driver application already exists for this email" },
          { status: 409 },
        );
      }

      const docsJson = JSON.stringify(documents || {});

      // Automated document checks: AI vision when configured, manual review otherwise.
      const verification = await verifyDriverDocuments({
        documents: documents || {},
        expected: {
          firstName: first_name,
          lastName: last_name,
          licenseNumber: license_number,
          vehiclePlate: vehicle_plate,
        },
      });

      const result = await sql`
        INSERT INTO drivers (
          clerk_id, first_name, last_name, phone, email,
          vehicle_type, vehicle_make, vehicle_model, vehicle_year,
          vehicle_color, vehicle_plate, car_seats, license_number,
          documents_url, status, submitted_at, profile_image_url,
          document_status, document_checks, document_checked_at
        ) VALUES (
          ${user.clerkId}, ${first_name}, ${last_name}, ${phone}, ${email},
          ${vehicle_type || "Economy"}, ${vehicle_make}, ${vehicle_model}, ${vehicle_year || null},
          ${vehicle_color}, ${vehicle_plate}, ${car_seats || 4}, ${license_number},
          ${docsJson}::jsonb, 'pending', NOW(), ${documents?.profile_photo || null},
          ${verification.status}, ${JSON.stringify(verification.checks)}::jsonb, NOW()
        )
        RETURNING id, status, document_status
      `;

      return Response.json(
        {
          data: {
            driver_id: result[0].id,
            status: result[0].status,
            document_status: result[0].document_status,
            document_summary: verification.summary,
            message: "Driver application submitted successfully",
          },
        },
        { status: 201 },
      );
    }

    const driver = await findDriverByEmail(user.email);
    if (!driver) {
      return Response.json({ error: "Driver profile not found" }, { status: 404 });
    }

    if (driver.status !== "approved") {
      return Response.json(
        { error: "Driver account not approved", status: driver.status },
        { status: 403 },
      );
    }

    const driverId = driver.id;
    const { ride_id, is_available } = body;

    if (action === "message_rider") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      const ride = await sql`
        SELECT ride_id, user_id FROM rides
        WHERE ride_id = ${ride_id} AND driver_id = ${driverId}
        LIMIT 1
      `;
      if (ride.length === 0) {
        return Response.json({ error: "Ride not found" }, { status: 404 });
      }

      const userId = ride[0].user_id;
      const existing = await sql`
        SELECT id FROM conversations
        WHERE user_id = ${userId} AND driver_id = ${driverId}
          AND is_support = FALSE AND is_safety = FALSE AND is_promo = FALSE
        LIMIT 1
      `;
      let conversationId = existing[0]?.id;
      if (!conversationId) {
        const created = await sql`
          INSERT INTO conversations (user_id, driver_id)
          VALUES (${userId}, ${driverId})
          RETURNING id
        `;
        conversationId = created[0].id;
      }

      const rider = await sql`SELECT name FROM users WHERE id = ${userId} LIMIT 1`;
      return Response.json(
        { data: { conversation_id: conversationId, rider_name: rider[0]?.name || "Rider" } },
        { status: 200 },
      );
    }

    if (action === "accept") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }

      if (!driver.is_available) {
        return Response.json({ error: "Go online to accept rides" }, { status: 403 });
      }

      const busy = await sql`
        SELECT ride_id FROM rides
        WHERE driver_id = ${driverId} AND ride_status IN ('accepted', 'in_progress')
        LIMIT 1
      `;
      if (busy.length > 0) {
        return Response.json({ error: "You already have an active ride" }, { status: 409 });
      }

      const result = await sql`
        UPDATE rides
        SET ride_status = 'accepted', driver_id = ${driverId}
        WHERE ride_id = ${ride_id} AND ride_status = 'requested' AND driver_id IS NULL
          AND created_at > NOW() - INTERVAL '30 minutes'
          AND NOT (${driverId} = ANY(COALESCE(excluded_driver_ids, '{}')))
        RETURNING ride_id, user_id
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not available or already taken" }, { status: 400 });
      }
      await notifyUser(
        result[0].user_id,
        "Driver assigned",
        "A driver accepted your ride and is heading to your pickup point.",
        "ride",
        { ride_id: result[0].ride_id },
      );
      return Response.json(
        { data: { accepted: true, ride_id: result[0].ride_id } },
        { status: 200 },
      );
    }

    if (action === "decline") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      await sql`
        UPDATE rides
        SET excluded_driver_ids = array_append(
          COALESCE(excluded_driver_ids, '{}'), ${driverId}
        )
        WHERE ride_id = ${ride_id} AND ride_status = 'requested'
      `;
      return Response.json({ data: { declined: true } }, { status: 200 });
    }

    if (action === "arrive") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      const result = await sql`
        UPDATE rides SET ride_status = 'arrived'
        WHERE ride_id = ${ride_id} AND driver_id = ${driverId} AND ride_status = 'accepted'
        RETURNING ride_id, user_id
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not found or not accepted" }, { status: 400 });
      }
      await notifyUser(
        result[0].user_id,
        "Driver arrived",
        "Your driver is at the pickup point. Meet them to start the trip.",
        "ride",
        { ride_id: result[0].ride_id },
      );
      return Response.json(
        { data: { arrived: true, ride_id: result[0].ride_id } },
        { status: 200 },
      );
    }

    if (action === "start") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      const result = await sql`
        UPDATE rides SET ride_status = 'in_progress'
        WHERE ride_id = ${ride_id} AND driver_id = ${driverId}
          AND ride_status IN ('accepted', 'arrived')
        RETURNING ride_id, user_id
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not found or not in accepted state" }, { status: 400 });
      }
      await notifyUser(
        result[0].user_id,
        "Ride started",
        "You're on your way to the destination. Enjoy your trip!",
        "ride",
        { ride_id: result[0].ride_id },
      );
      return Response.json(
        { data: { started: true, ride_id: result[0].ride_id } },
        { status: 200 },
      );
    }

    if (action === "complete") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      const result = await sql`
        UPDATE rides SET ride_status = 'completed', completed_at = NOW()
        WHERE ride_id = ${ride_id} AND driver_id = ${driverId} AND ride_status = 'in_progress'
        RETURNING ride_id, user_id
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not found or not in progress" }, { status: 400 });
      }
      await sql`
        UPDATE users SET total_trips = total_trips + 1 WHERE id = ${result[0].user_id}
      `;
      await notifyUser(
        result[0].user_id,
        "Ride completed",
        "You've arrived. Tap to rate your driver and pay if you haven't yet.",
        "ride",
        { ride_id: result[0].ride_id },
      );
      return Response.json(
        { data: { completed: true, ride_id: result[0].ride_id } },
        { status: 200 },
      );
    }

    if (action === "cancel") {
      if (!ride_id) {
        return Response.json({ error: "Missing ride_id" }, { status: 400 });
      }
      // Before pickup, put the ride back in the pool for another driver.
      // Once the trip is in progress, a driver cancel ends the ride.
      const result = await sql`
        UPDATE rides
        SET ride_status = CASE
              WHEN ride_status IN ('accepted', 'arrived') THEN 'requested' ELSE 'canceled' END,
            driver_id = CASE
              WHEN ride_status IN ('accepted', 'arrived') THEN NULL ELSE driver_id END,
            excluded_driver_ids = array_append(
              COALESCE(excluded_driver_ids, '{}'), ${driverId}
            ),
            cancelled_at = CASE WHEN ride_status = 'in_progress' THEN NOW() ELSE cancelled_at END
        WHERE ride_id = ${ride_id} AND driver_id = ${driverId}
          AND ride_status IN ('accepted', 'arrived', 'in_progress')
        RETURNING ride_id, user_id, ride_status
      `;
      if (result.length === 0) {
        return Response.json({ error: "Ride not found or cannot be canceled" }, { status: 400 });
      }

      const reassigned = result[0].ride_status === "requested";
      await notifyUser(
        result[0].user_id,
        reassigned ? "Finding another driver" : "Ride canceled by driver",
        reassigned
          ? "Your driver canceled, so we're matching you with another nearby driver."
          : "Your driver canceled the trip. Contact support if you were charged.",
        "ride",
        { ride_id: result[0].ride_id },
      );

      return Response.json(
        { data: { canceled: true, reassigned, ride_id: result[0].ride_id } },
        { status: 200 },
      );
    }

    if (action === "update_location") {
      const { latitude, longitude } = body;
      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        return Response.json({ error: "Invalid coordinates" }, { status: 400 });
      }
      await sql`
        UPDATE drivers SET current_latitude = ${latitude}, current_longitude = ${longitude}
        WHERE id = ${driverId}
      `;
      return Response.json({ data: { updated: true } }, { status: 200 });
    }

    if (action === "toggle_availability") {
      await sql`
        UPDATE drivers SET is_available = ${is_available}
        WHERE id = ${driverId}
      `;
      return Response.json({ data: { is_available } }, { status: 200 });
    }

    return Response.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    console.error("POST /driver-ride error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
