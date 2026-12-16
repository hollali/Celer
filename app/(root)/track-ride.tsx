import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Map from "@/components/Map";
import CustomButton from "@/components/customButton";
import { CURRENCY_SYMBOL } from "@/constants";
import { fetchAPI } from "@/lib/fetch";
import { getDistanceKm, getRoute } from "@/lib/map";
import { useTheme } from "@/lib/ThemeContext";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";
import { canCancelRide, canPayRide } from "@/lib/ride-status";
import { MarkerData, Ride } from "@/types/type";

interface TrackingDriver {
  first_name: string;
  last_name: string;
  car_seats: number;
  phone?: string;
  rating?: number;
  vehicle_make?: string;
  vehicle_model?: string;
  vehicle_color?: string;
  vehicle_plate?: string;
  current_latitude?: number | null;
  current_longitude?: number | null;
}

interface TrackingRide extends Ride {
  driver: TrackingDriver | null;
}

const STATUS_STEPS: { key: Ride["ride_status"]; label: string; icon: string }[] = [
  { key: "requested", label: "Requested", icon: "time-outline" },
  { key: "accepted", label: "Driver assigned", icon: "car-outline" },
  { key: "arrived", label: "Driver arrived", icon: "location-outline" },
  { key: "in_progress", label: "On the way", icon: "navigate-outline" },
  { key: "completed", label: "Completed", icon: "checkmark-circle-outline" },
];

const POLL_INTERVAL_MS = 10_000;

const TrackRide = () => {
  const { getToken, isLoaded } = useAuth();
  const { isDark } = useTheme();
  const { ride_id } = useLocalSearchParams<{ ride_id?: string }>();
  const rideId = Number(ride_id);

  const [ride, setRide] = useState<TrackingRide | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<{ latitude: number; longitude: number }[] | undefined>(
    undefined,
  );
  const [routeInfo, setRouteInfo] = useState<{
    durationMin: number;
    distanceKm: number;
  } | null>(null);
  const [messaging, setMessaging] = useState(false);
  const routeForRide = useRef<number | null>(null);

  const loadRide = useCallback(async () => {
    if (!rideId || isNaN(rideId)) {
      setError("Missing ride information");
      setLoading(false);
      return;
    }
    try {
      const token = await getToken();
      const result = await fetchAPI(`/(api)/ride?ride_id=${rideId}`, undefined, token);
      if (result?.data) {
        const rideData = result.data as TrackingRide;
        setRide(rideData);
        setError(null);

        // Compute the route once per ride, not on every poll.
        if (
          rideData.ride_id &&
          routeForRide.current !== rideData.ride_id &&
          rideData.origin_latitude != null &&
          rideData.destination_latitude != null
        ) {
          routeForRide.current = rideData.ride_id;
          getRoute({
            originLatitude: rideData.origin_latitude,
            originLongitude: rideData.origin_longitude,
            destinationLatitude: rideData.destination_latitude,
            destinationLongitude: rideData.destination_longitude,
          }).then((res) => {
            if (res) {
              setRoute(res.coordinates);
              setRouteInfo({ durationMin: res.durationMin, distanceKm: res.distanceKm });
            }
          });
        }
      } else {
        setError("Ride not found");
      }
    } catch (e) {
      setError((e as Error).message || "Could not load ride");
    } finally {
      setLoading(false);
    }
  }, [rideId, getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    loadRide();
    const timer = setInterval(loadRide, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isLoaded, loadRide]);

  const driverMarker = useMemo<MarkerData[]>(() => {
    const driver = ride?.driver;
    if (
      !driver ||
      typeof driver.current_latitude !== "number" ||
      typeof driver.current_longitude !== "number"
    ) {
      return [];
    }
    return [
      {
        id: ride?.driver_id ?? 0,
        latitude: driver.current_latitude,
        longitude: driver.current_longitude,
        title: `${driver.first_name} ${driver.last_name}`,
        first_name: driver.first_name,
        last_name: driver.last_name,
        profile_image_url: "",
        car_image_url: "",
        car_seats: driver.car_seats,
        rating: driver.rating ?? 5,
      },
    ];
  }, [ride]);

  const messageDriver = async () => {
    if (!ride?.driver_id || messaging) return;
    setMessaging(true);
    try {
      const token = await getToken();
      const result = await fetchAPI(
        "/(api)/chat",
        { method: "POST", body: JSON.stringify({ driver_id: ride.driver_id }) },
        token,
      );
      const conversationId = result?.data?.id;
      if (conversationId) {
        const driverName = ride.driver
          ? `${ride.driver.first_name} ${ride.driver.last_name}`
          : "Driver";
        router.push(
          `/(root)/messages/${conversationId}?name=${encodeURIComponent(driverName)}&role=user`,
        );
      }
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not open messages.");
    } finally {
      setMessaging(false);
    }
  };

  const driverDistanceKm =
    ride?.driver?.current_latitude != null &&
    ride?.driver?.current_longitude != null &&
    ride?.origin_latitude != null &&
    ride?.origin_longitude != null &&
    (ride.ride_status === "accepted" || ride.ride_status === "arrived")
      ? getDistanceKm(
          ride.driver.current_latitude,
          ride.driver.current_longitude,
          ride.origin_latitude,
          ride.origin_longitude,
        )
      : null;

  const callDriver = () => {
    const phone = ride?.driver?.phone;
    if (!phone) {
      Alert.alert("No phone number", "The driver has not provided a phone number.");
      return;
    }
    Linking.openURL(`tel:${phone}`);
  };

  const cancelRide = () => {
    if (!ride) return;
    Alert.alert("Cancel Ride", "Are you sure you want to cancel this ride?", [
      { text: "No", style: "cancel" },
      {
        text: "Yes, Cancel",
        style: "destructive",
        onPress: async () => {
          try {
            const token = await getToken();
            await fetchAPI(`/(api)/ride?ride_id=${ride.ride_id}`, { method: "DELETE" }, token);
            await loadRide();
          } catch {
            Alert.alert("Error", "Failed to cancel ride. Please try again.");
          }
        },
      },
    ]);
  };

  const currentStep = ride ? STATUS_STEPS.findIndex((step) => step.key === ride.ride_status) : -1;

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      <View className="flex-row items-center border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
        <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
          <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
        </TouchableOpacity>
        <Text
          className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
          {...a11yHeader("Track your ride")}
        >
          Track your ride
        </Text>
        <View className="ml-auto flex-row items-center">
          <View className="h-2 w-2 rounded-full bg-success-500" {...a11y("Live updates on")} />
          <Text className="ml-1 font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary">
            Live
          </Text>
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0286FF" />
          <Text className="mt-3 font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
            Loading ride...
          </Text>
        </View>
      ) : error || !ride ? (
        <View className="flex-1 items-center justify-center px-6">
          <Ionicons name="alert-circle-outline" size={44} color="#EF4444" />
          <Text className="mt-3 text-center font-JakartaMedium text-base text-slate-600 dark:text-dark-text-secondary">
            {error || "Ride not found"}
          </Text>
          <View className="mt-4 w-40">
            <CustomButton title="Retry" onPress={loadRide} />
          </View>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="pb-8">
          <View className="mx-5 mt-4 h-56 overflow-hidden rounded-2xl">
            <Map
              userLocation={{ latitude: ride.origin_latitude, longitude: ride.origin_longitude }}
              destination={{
                latitude: ride.destination_latitude,
                longitude: ride.destination_longitude,
              }}
              extraMarkers={driverMarker}
              route={route}
              fitRoute
            />
          </View>

          <View className="mx-5 mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="mb-3 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
              Ride status
            </Text>
            {ride.ride_status === "canceled" ? (
              <View className="flex-row items-center">
                <Ionicons name="close-circle-outline" size={22} color="#EF4444" />
                <Text className="ml-2 font-JakartaSemiBold text-base text-red-500">
                  This ride was canceled
                </Text>
              </View>
            ) : (
              STATUS_STEPS.map((step, index) => {
                const done = index <= currentStep;
                return (
                  <View key={step.key} className="flex-row">
                    <View className="items-center">
                      <View
                        className={`h-8 w-8 items-center justify-center rounded-full ${
                          done ? "bg-primary-500" : "bg-slate-100 dark:bg-dark-border"
                        }`}
                      >
                        <Ionicons
                          name={step.icon as React.ComponentProps<typeof Ionicons>["name"]}
                          size={16}
                          color={done ? "#FFFFFF" : "#94a3b8"}
                        />
                      </View>
                      {index < STATUS_STEPS.length - 1 && (
                        <View
                          className={`h-6 w-0.5 ${index < currentStep ? "bg-primary-500" : "bg-slate-200 dark:bg-dark-border"}`}
                        />
                      )}
                    </View>
                    <Text
                      className={`ml-3 mt-1.5 font-JakartaMedium text-sm ${
                        done
                          ? "text-slate-900 dark:text-dark-text"
                          : "text-slate-400 dark:text-dark-text-tertiary"
                      }`}
                    >
                      {step.label}
                    </Text>
                  </View>
                );
              })
            )}
          </View>

          <View className="mx-5 mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="mb-3 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
              Trip
            </Text>
            <View className="mb-2 flex-row items-start">
              <View className="mt-1.5 h-2 w-2 rounded-full bg-primary-500" />
              <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-700 dark:text-dark-text">
                {ride.origin_address}
              </Text>
            </View>
            <View className="flex-row items-start">
              <View className="mt-1.5 h-2 w-2 rounded-full bg-general-400" />
              <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-700 dark:text-dark-text">
                {ride.destination_address}
              </Text>
            </View>
            {routeInfo && (
              <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3 dark:border-dark-border">
                <Text className="font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                  Route
                </Text>
                <Text className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text">
                  {routeInfo.distanceKm.toFixed(1)} km · ~{routeInfo.durationMin} min
                </Text>
              </View>
            )}
            <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3 dark:border-dark-border">
              <Text className="font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                Fare
              </Text>
              <Text className="font-JakartaExtraBold text-lg text-primary-500">
                {CURRENCY_SYMBOL}
                {ride.fare_price}
              </Text>
            </View>
          </View>

          {ride.ride_status === "requested" && (
            <View className="bg-primary-50 mx-5 mt-4 flex-row items-center rounded-2xl border border-primary-200 p-4 dark:border-primary-700/30 dark:bg-primary-900/20">
              <ActivityIndicator size="small" color="#0286FF" />
              <Text className="ml-3 flex-1 font-JakartaMedium text-sm text-primary-700 dark:text-primary-300">
                Finding a nearby driver. Their details will appear here as soon as they accept.
              </Text>
            </View>
          )}

          {ride.driver && (
            <View className="mx-5 mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
              <Text className="mb-3 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
                Driver
              </Text>
              <View className="flex-row items-center">
                <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-900/30">
                  <Ionicons name="person" size={22} color="#0286FF" />
                </View>
                <View className="ml-3 flex-1">
                  <Text className="font-JakartaSemiBold text-base text-slate-900 dark:text-dark-text">
                    {ride.driver.first_name} {ride.driver.last_name}
                  </Text>
                  <Text className="font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                    {[
                      ride.driver.vehicle_color,
                      ride.driver.vehicle_make,
                      ride.driver.vehicle_model,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    {ride.driver.vehicle_plate ? ` · ${ride.driver.vehicle_plate}` : ""}
                  </Text>
                  <Text className="mt-0.5 font-JakartaMedium text-xs text-amber-600 dark:text-amber-400">
                    ★ {ride.driver.rating?.toFixed?.(1) ?? ride.driver.rating}
                    {driverDistanceKm != null
                      ? ` · ${driverDistanceKm.toFixed(1)} km from pickup`
                      : ""}
                  </Text>
                </View>
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={messageDriver}
                    disabled={messaging}
                    className="h-11 w-11 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-900/30"
                    {...a11yButton("Message driver", "Chat with your driver", messaging)}
                  >
                    {messaging ? (
                      <ActivityIndicator size="small" color="#0286FF" />
                    ) : (
                      <Ionicons name="chatbubble-ellipses" size={20} color="#0286FF" />
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={callDriver}
                    className="h-11 w-11 items-center justify-center rounded-full bg-success-100 dark:bg-success-900/30"
                    {...a11yButton("Call driver", "Call your driver by phone")}
                  >
                    <Ionicons name="call" size={20} color="#22C55E" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          <View className="mx-5 mt-5 flex-row gap-3">
            {canCancelRide(ride) && (
              <CustomButton
                title="Cancel Ride"
                onPress={cancelRide}
                bgVariant="secondary"
                textVariant="primary"
                className="flex-1"
              />
            )}
            {canPayRide(ride) && (
              <CustomButton
                title={`Pay ${CURRENCY_SYMBOL}${ride.fare_price}`}
                onPress={() =>
                  router.push(
                    `/(root)/payment?rideData=${encodeURIComponent(JSON.stringify(ride))}`,
                  )
                }
                className="flex-1 bg-primary-500"
              />
            )}
            {ride.ride_status === "completed" && (
              <CustomButton
                title="Rate this ride"
                onPress={() =>
                  router.push({
                    pathname: "/(root)/rate-ride",
                    params: {
                      ride_id: String(ride.ride_id),
                      driver_name: ride.driver
                        ? `${ride.driver.first_name} ${ride.driver.last_name}`
                        : "",
                      origin_address: ride.origin_address,
                      destination_address: ride.destination_address,
                    },
                  })
                }
                className="flex-1 bg-primary-500"
              />
            )}
          </View>

          <Text className="mx-5 mt-3 text-center font-JakartaMedium text-xs text-slate-400 dark:text-dark-text-tertiary">
            Updates automatically every {POLL_INTERVAL_MS / 1000} seconds
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default TrackRide;
