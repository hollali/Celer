import {
  canCancelRide,
  canPayRide,
  getRideStepIndex,
  isActiveRideStatus,
} from "@/lib/ride-status";

describe("isActiveRideStatus", () => {
  it("treats requested, accepted, arrived and in_progress as active", () => {
    expect(isActiveRideStatus("requested")).toBe(true);
    expect(isActiveRideStatus("accepted")).toBe(true);
    expect(isActiveRideStatus("arrived")).toBe(true);
    expect(isActiveRideStatus("in_progress")).toBe(true);
  });

  it("treats completed and canceled as inactive", () => {
    expect(isActiveRideStatus("completed")).toBe(false);
    expect(isActiveRideStatus("canceled")).toBe(false);
  });
});

describe("canPayRide", () => {
  it("allows payment only for completed, unpaid rides", () => {
    expect(canPayRide({ ride_status: "completed", payment_status: "pending" })).toBe(true);
  });

  it("blocks payment before the trip is completed", () => {
    expect(canPayRide({ ride_status: "requested", payment_status: "pending" })).toBe(false);
    expect(canPayRide({ ride_status: "accepted", payment_status: "pending" })).toBe(false);
    expect(canPayRide({ ride_status: "in_progress", payment_status: "pending" })).toBe(false);
  });

  it("blocks double payment", () => {
    expect(canPayRide({ ride_status: "completed", payment_status: "paid" })).toBe(false);
  });
});

describe("canCancelRide", () => {
  it("allows cancel before the trip starts", () => {
    expect(canCancelRide({ ride_status: "requested" })).toBe(true);
    expect(canCancelRide({ ride_status: "accepted" })).toBe(true);
    expect(canCancelRide({ ride_status: "arrived" })).toBe(true);
  });

  it("blocks cancel once in progress or finished", () => {
    expect(canCancelRide({ ride_status: "in_progress" })).toBe(false);
    expect(canCancelRide({ ride_status: "completed" })).toBe(false);
  });
});

describe("getRideStepIndex", () => {
  it("returns the step order", () => {
    expect(getRideStepIndex("requested")).toBe(0);
    expect(getRideStepIndex("accepted")).toBe(1);
    expect(getRideStepIndex("arrived")).toBe(2);
    expect(getRideStepIndex("in_progress")).toBe(3);
    expect(getRideStepIndex("completed")).toBe(4);
  });

  it("returns -1 for unknown statuses", () => {
    expect(getRideStepIndex("canceled")).toBe(-1);
  });
});
