import { rankDrivers, scoreDriver } from "@/lib/dispatch";

describe("scoreDriver", () => {
  it("always returns a score between 0 and 1", () => {
    for (const candidate of [
      { id: 1, distanceKm: 0, rating: 5, carSeats: 7 },
      { id: 2, distanceKm: 50, rating: 0, carSeats: 1 },
      { id: 3 },
    ]) {
      const score = scoreDriver(candidate);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
    }
  });

  it("prefers closer drivers", () => {
    expect(scoreDriver({ id: 1, distanceKm: 1, rating: 4.5 })).toBeGreaterThan(
      scoreDriver({ id: 2, distanceKm: 10, rating: 4.5 }),
    );
  });

  it("prefers higher ratings at the same distance", () => {
    expect(scoreDriver({ id: 1, distanceKm: 5, rating: 5 })).toBeGreaterThan(
      scoreDriver({ id: 2, distanceKm: 5, rating: 3 }),
    );
  });

  it("assigns a neutral proximity score when distance is unknown", () => {
    const unknown = scoreDriver({ id: 1, rating: 5, carSeats: 4 });
    const far = scoreDriver({ id: 2, distanceKm: 15, rating: 5, carSeats: 4 });
    expect(unknown).toBeGreaterThan(far);
  });
});

describe("rankDrivers", () => {
  it("sorts by dispatch score descending", () => {
    const ranked = rankDrivers([
      { id: 1, distanceKm: 12, rating: 4 },
      { id: 2, distanceKm: 1, rating: 5 },
      { id: 3, distanceKm: 6, rating: 4.8 },
    ]);
    expect(ranked.map((d) => d.id)).toEqual([2, 3, 1]);
  });

  it("breaks ties by id", () => {
    const ranked = rankDrivers([
      { id: 5, distanceKm: 3, rating: 4, carSeats: 4 },
      { id: 2, distanceKm: 3, rating: 4, carSeats: 4 },
    ]);
    expect(ranked.map((d) => d.id)).toEqual([2, 5]);
  });

  it("does not mutate the input array", () => {
    const input = [
      { id: 1, distanceKm: 9 },
      { id: 2, distanceKm: 1 },
    ];
    rankDrivers(input);
    expect(input.map((d) => d.id)).toEqual([1, 2]);
  });
});
