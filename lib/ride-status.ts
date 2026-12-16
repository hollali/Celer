export const RIDE_STEPS = ["requested", "accepted", "arrived", "in_progress", "completed"] as const;

export const ACTIVE_RIDE_STATUSES = ["requested", "accepted", "arrived", "in_progress"] as const;

export function isActiveRideStatus(status: string): boolean {
  return (ACTIVE_RIDE_STATUSES as readonly string[]).includes(status);
}

/** A rider can only pay once the trip is completed and still unpaid. */
export function canPayRide(ride: { ride_status: string; payment_status: string }): boolean {
  return ride.ride_status === "completed" && ride.payment_status === "pending";
}

/** A rider can cancel before the trip starts. */
export function canCancelRide(ride: { ride_status: string }): boolean {
  return (
    ride.ride_status === "requested" ||
    ride.ride_status === "accepted" ||
    ride.ride_status === "arrived"
  );
}

export function getRideStepIndex(status: string): number {
  return (RIDE_STEPS as readonly string[]).indexOf(status);
}
