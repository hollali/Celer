/**
 * Driver dispatch ranking.
 * Combines pickup proximity, driver rating and vehicle capacity into a
 * 0..1 score. Pure functions so the weights can be tuned and tested.
 */

export interface DispatchCandidate {
  id: number;
  distanceKm?: number | null;
  rating?: number | null;
  carSeats?: number | null;
}

const WEIGHTS = {
  proximity: 0.6,
  rating: 0.3,
  capacity: 0.1,
};

const MAX_RADIUS_KM = 15;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function scoreDriver(candidate: DispatchCandidate): number {
  const proximity =
    candidate.distanceKm != null ? clamp01(1 - candidate.distanceKm / MAX_RADIUS_KM) : 0.3;
  const rating = clamp01((candidate.rating ?? 5) / 5);
  const capacity = clamp01((candidate.carSeats ?? 4) / 6);

  const score =
    proximity * WEIGHTS.proximity + rating * WEIGHTS.rating + capacity * WEIGHTS.capacity;

  return Math.round(score * 1000) / 1000;
}

export function rankDrivers<T extends DispatchCandidate>(
  drivers: T[],
): (T & { dispatch_score: number })[] {
  return drivers
    .map((driver) => ({ ...driver, dispatch_score: scoreDriver(driver) }))
    .sort((a, b) => b.dispatch_score - a.dispatch_score || a.id - b.id);
}
