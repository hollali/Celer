import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

import { fetchAPI } from "./fetch";

export const BACKGROUND_LOCATION_TASK = "celer-driver-location";

// Must be defined at module scope, before any task can be launched.
TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.error("Background location error:", error.message);
    return;
  }

  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  const latest = locations?.[locations.length - 1];
  if (!latest) return;

  try {
    await fetchAPI("/(api)/driver-ride", {
      method: "POST",
      body: JSON.stringify({
        action: "update_location",
        latitude: latest.coords.latitude,
        longitude: latest.coords.longitude,
      }),
    });
  } catch {
    // Offline or logged out: the next update will retry.
  }
});

/** Starts background location updates while a driver is on a ride. */
export async function startBackgroundLocation(): Promise<boolean> {
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    if (foreground.status !== "granted") return false;

    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.status !== "granted") return false;

    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
      return true;
    }

    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 30000,
      distanceInterval: 25,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Celer driver on a ride",
        notificationBody: "Sharing your location with the rider.",
        notificationColor: "#0286FF",
      },
    });
    return true;
  } catch (e) {
    // Expected in Expo Go or when background permission is unavailable.
    console.warn("Background location unavailable:", e);
    return false;
  }
}

export async function stopBackgroundLocation() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // Nothing running.
  }
}
