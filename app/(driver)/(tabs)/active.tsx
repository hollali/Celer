import { useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import * as Location from "expo-location";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import CustomButton from "@/components/customButton";
import Map from "@/components/Map";
import { CURRENCY_SYMBOL } from "@/constants";
import { fetchAPI } from "@/lib/fetch";
import { startBackgroundLocation, stopBackgroundLocation } from "@/lib/location-task";
import { getRoute } from "@/lib/map";
import { useTheme } from "@/lib/ThemeContext";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";

interface ActiveRide {
  ride_id: number;
  origin_address: string;
  destination_address: string;
  origin_latitude: number;
  origin_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  fare_price: number;
  ride_time: number;
  ride_status: "accepted" | "arrived" | "in_progress";
  created_at: string;
  user: { name: string; phone?: string } | null;
}

const ActiveRide = () => {
  const { getToken, isLoaded } = useAuth();
  const { isDark, useLiquidGlass } = useTheme();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [updating, setUpdating] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [route, setRoute] = useState<{ latitude: number; longitude: number }[] | undefined>(
    undefined,
  );

  const pickupLat = activeRide?.origin_latitude;
  const pickupLng = activeRide?.origin_longitude;
  const dropLat = activeRide?.destination_latitude;
  const dropLng = activeRide?.destination_longitude;

  useEffect(() => {
    if (pickupLat == null || pickupLng == null || dropLat == null || dropLng == null) {
      setRoute(undefined);
      return;
    }
    let active = true;
    getRoute({
      originLatitude: pickupLat,
      originLongitude: pickupLng,
      destinationLatitude: dropLat,
      destinationLongitude: dropLng,
    }).then((result) => {
      if (active && result) setRoute(result.coordinates);
    });
    return () => {
      active = false;
    };
  }, [pickupLat, pickupLng, dropLat, dropLng]);

  const fetchActiveRide = useCallback(async () => {
    try {
      const token = await getToken();
      const data = await fetchAPI("/(api)/driver-ride?action=active", undefined, token);
      setActiveRide(data?.data || null);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message || "Could not load your active ride.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    fetchActiveRide();
    const timer = setInterval(fetchActiveRide, 15000);
    return () => clearInterval(timer);
  }, [isLoaded, fetchActiveRide]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchActiveRide();
  }, [fetchActiveRide]);

  // Share the driver's location with the rider's tracking screen while on a ride.
  // Depend on the ride id (not the polled object) so polling doesn't restart the timer.
  const activeRideId = activeRide?.ride_id;
  useEffect(() => {
    if (!activeRideId) return;
    let canceled = false;

    const pushLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted" || canceled) return;
        const position = await Location.getCurrentPositionAsync({});
        if (canceled) return;
        const token = await getToken();
        await fetchAPI(
          "/(api)/driver-ride",
          {
            method: "POST",
            body: JSON.stringify({
              action: "update_location",
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          },
          token,
        );
      } catch {
        // location is best-effort
      }
    };

    pushLocation();
    startBackgroundLocation();
    const timer = setInterval(pushLocation, 30000);
    return () => {
      canceled = true;
      clearInterval(timer);
      stopBackgroundLocation();
    };
  }, [activeRideId, getToken]);

  const handleArrive = async () => {
    if (!activeRide) return;
    setUpdating(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/driver-ride",
        {
          method: "POST",
          body: JSON.stringify({ action: "arrive", ride_id: activeRide.ride_id }),
        },
        token,
      );
      fetchActiveRide();
    } catch {
      Alert.alert("Error", "Failed to update ride status.");
    } finally {
      setUpdating(false);
    }
  };

  const handleStartRide = async () => {
    if (!activeRide) return;
    setUpdating(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/driver-ride",
        {
          method: "POST",
          body: JSON.stringify({ action: "start", ride_id: activeRide.ride_id }),
        },
        token,
      );
      fetchActiveRide();
    } catch {
      Alert.alert("Error", "Failed to start ride.");
    } finally {
      setUpdating(false);
    }
  };

  const handleCompleteRide = async () => {
    if (!activeRide) return;
    setUpdating(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/driver-ride",
        {
          method: "POST",
          body: JSON.stringify({ action: "complete", ride_id: activeRide.ride_id }),
        },
        token,
      );
      Alert.alert("Ride Completed", "Great work! The ride has been completed.", [
        { text: "OK", onPress: () => fetchActiveRide() },
      ]);
    } catch {
      Alert.alert("Error", "Failed to complete ride.");
    } finally {
      setUpdating(false);
    }
  };

  const messageRider = async () => {
    if (!activeRide || messaging) return;
    setMessaging(true);
    try {
      const token = await getToken();
      const result = await fetchAPI(
        "/(api)/driver-ride",
        {
          method: "POST",
          body: JSON.stringify({ action: "message_rider", ride_id: activeRide.ride_id }),
        },
        token,
      );
      const conversationId = result?.data?.conversation_id;
      if (conversationId) {
        const name = result?.data?.rider_name || activeRide.user?.name || "Rider";
        router.push(
          `/(root)/messages/${conversationId}?name=${encodeURIComponent(name)}&role=driver`,
        );
      }
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not open messages.");
    } finally {
      setMessaging(false);
    }
  };

  const callRider = () => {
    const phone = activeRide?.user?.phone;
    if (!phone) {
      Alert.alert("No phone number", "This rider has not added a phone number.");
      return;
    }
    Linking.openURL(`tel:${phone}`);
  };

  const openNavigation = () => {
    if (!activeRide) return;
    const target =
      activeRide.ride_status === "accepted"
        ? { lat: activeRide.origin_latitude, lng: activeRide.origin_longitude, label: "pickup" }
        : {
            lat: activeRide.destination_latitude,
            lng: activeRide.destination_longitude,
            label: "destination",
          };
    if (!target.lat || !target.lng) {
      Alert.alert("Navigation unavailable", "This ride has no coordinates saved.");
      return;
    }
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}&travelmode=driving`,
    );
  };

  const handleCancelRide = () => {
    if (!activeRide) return;
    Alert.alert("Cancel Ride", "Are you sure you want to cancel this ride?", [
      { text: "No", style: "cancel" },
      {
        text: "Yes, Cancel",
        style: "destructive",
        onPress: async () => {
          setUpdating(true);
          try {
            const token = await getToken();
            await fetchAPI(
              "/(api)/driver-ride",
              {
                method: "POST",
                body: JSON.stringify({ action: "cancel", ride_id: activeRide.ride_id }),
              },
              token,
            );
            fetchActiveRide();
          } catch {
            Alert.alert("Error", "Failed to cancel ride.");
          } finally {
            setUpdating(false);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView className="flex-1 bg-general-500 dark:bg-dark-bg">
      <ScrollView
        contentContainerClassName="pb-24"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#0286FF"
            colors={["#0286FF"]}
          />
        }
      >
        <View className="px-5 pb-3 pt-4">
          <Text
            className="font-JakartaExtraBold text-2xl text-black dark:text-dark-text"
            {...a11yHeader("Active Ride")}
          >
            Active Ride
          </Text>
        </View>

        {loadError && !loading && (
          <View className="mx-5 mb-3 rounded-xl bg-red-50 p-3 dark:bg-red-900/20">
            <Text className="text-center font-JakartaMedium text-xs text-red-600 dark:text-red-400">
              {loadError}
            </Text>
            <TouchableOpacity onPress={fetchActiveRide} className="mt-1">
              <Text className="text-center font-JakartaBold text-xs text-primary-500">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View className="items-center py-20">
            <ActivityIndicator size="large" color="#0286FF" />
          </View>
        ) : !activeRide ? (
          <View className="items-center px-5 py-20">
            <Ionicons name="checkmark-circle-outline" size={64} color="#94a3b8" />
            <Text className="mt-4 font-JakartaBold text-lg text-secondary-900 dark:text-dark-text">
              No active ride
            </Text>
            <Text className="mt-1 text-center font-JakartaMedium text-sm text-general-200 dark:text-dark-text-secondary">
              Accept a ride request to get started.
            </Text>
          </View>
        ) : (
          <View className="px-5">
            {/* Status badge */}
            <View
              className={`mb-4 self-start rounded-full px-4 py-2 ${
                activeRide.ride_status === "in_progress"
                  ? "bg-success-100 dark:bg-success-900/30"
                  : "bg-warning-100 dark:bg-warning-900/30"
              }`}
            >
              <Text
                className={`font-JakartaBold text-sm ${
                  activeRide.ride_status === "in_progress"
                    ? "text-success-600 dark:text-success-400"
                    : "text-warning-600 dark:text-warning-400"
                }`}
              >
                {activeRide.ride_status === "accepted"
                  ? "Heading to pickup"
                  : activeRide.ride_status === "arrived"
                    ? "At pickup point"
                    : "Ride in progress"}
              </Text>
            </View>

            {/* Trip map */}
            <View className="mb-4 h-48 overflow-hidden rounded-2xl">
              <Map
                userLocation={{
                  latitude: activeRide.origin_latitude,
                  longitude: activeRide.origin_longitude,
                }}
                destination={{
                  latitude: activeRide.destination_latitude,
                  longitude: activeRide.destination_longitude,
                }}
                route={route}
                fitRoute
              />
            </View>

            {/* Rider info */}
            <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
              <Text className="mb-3 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
                Rider
              </Text>
              <View className="flex-row items-center">
                <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-800">
                  <Ionicons name="person" size={22} color="#0286FF" />
                </View>
                <View className="ml-3 flex-1">
                  <Text className="font-JakartaSemiBold text-base text-slate-900 dark:text-dark-text">
                    {activeRide.user?.name || "Rider"}
                  </Text>
                  <Text className="font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                    {activeRide.user?.phone || "No phone number"}
                  </Text>
                </View>
              </View>
              <View className="mt-3 flex-row gap-2">
                <TouchableOpacity
                  onPress={callRider}
                  className="flex-1 flex-row items-center justify-center rounded-xl bg-success-100 py-2 dark:bg-success-900/30"
                  {...a11yButton("Call rider", "Call the rider by phone")}
                >
                  <Ionicons name="call" size={16} color="#22C55E" />
                  <Text className="ml-2 font-JakartaSemiBold text-sm text-success-600 dark:text-success-400">
                    Call
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={messageRider}
                  disabled={messaging}
                  className="flex-1 flex-row items-center justify-center rounded-xl bg-indigo-100 py-2 dark:bg-indigo-900/30"
                  {...a11yButton("Message rider", "Chat with the rider", messaging)}
                >
                  {messaging ? (
                    <ActivityIndicator size="small" color="#6366F1" />
                  ) : (
                    <Ionicons name="chatbubble-ellipses" size={16} color="#6366F1" />
                  )}
                  <Text className="ml-2 font-JakartaSemiBold text-sm text-indigo-600 dark:text-indigo-400">
                    Message
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={openNavigation}
                  className="flex-1 flex-row items-center justify-center rounded-xl bg-primary-100 py-2 dark:bg-primary-900/30"
                  {...a11yButton("Navigate", "Open directions in your maps app")}
                >
                  <Ionicons name="navigate" size={16} color="#0286FF" />
                  <Text className="ml-2 font-JakartaSemiBold text-sm text-primary-600 dark:text-primary-400">
                    Navigate
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Route */}
            <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
              <Text className="mb-3 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
                Route
              </Text>
              <View className="mb-3 flex-row items-start">
                <View className="mt-2 h-2 w-2 rounded-full bg-primary-500" />
                <View className="ml-3 flex-1">
                  <Text className="font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary">
                    Pickup
                  </Text>
                  <Text className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text">
                    {activeRide.origin_address}
                  </Text>
                </View>
              </View>
              <View className="mb-3 ml-[3px] h-4 border-l-2 border-dashed border-slate-300 dark:border-dark-border" />
              <View className="flex-row items-start">
                <View className="mt-2 h-2 w-2 rounded-full bg-general-400" />
                <View className="ml-3 flex-1">
                  <Text className="font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary">
                    Drop-off
                  </Text>
                  <Text className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text">
                    {activeRide.destination_address}
                  </Text>
                </View>
              </View>
            </View>

            {/* Fare */}
            <View className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
              <View className="flex-row items-center justify-between">
                <Text className="font-JakartaMedium text-base text-slate-700 dark:text-dark-text">
                  Fare
                </Text>
                <Text className="font-JakartaExtraBold text-xl text-primary-500">
                  {CURRENCY_SYMBOL}
                  {activeRide.fare_price}
                </Text>
              </View>
              <View className="mt-2 flex-row items-center justify-between">
                <Text className="font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                  Duration
                </Text>
                <Text className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text">
                  ~{activeRide.ride_time} min
                </Text>
              </View>
            </View>

            {/* Actions */}
            <View className="flex-row gap-3">
              {activeRide.ride_status !== "in_progress" ? (
                <>
                  <CustomButton
                    title="Cancel"
                    onPress={handleCancelRide}
                    bgVariant="secondary"
                    textVariant="primary"
                    className="flex-1"
                    disabled={updating}
                  />
                  <CustomButton
                    title={
                      updating
                        ? "Updating..."
                        : activeRide.ride_status === "arrived"
                          ? "Start Ride"
                          : "I've Arrived"
                    }
                    onPress={activeRide.ride_status === "arrived" ? handleStartRide : handleArrive}
                    className="flex-1 bg-primary-500"
                    disabled={updating}
                  />
                </>
              ) : (
                <>
                  <CustomButton
                    title="Cancel"
                    onPress={handleCancelRide}
                    bgVariant="secondary"
                    textVariant="primary"
                    className="flex-1"
                    disabled={updating}
                  />
                  <CustomButton
                    title={updating ? "Completing..." : "Complete Ride"}
                    onPress={handleCompleteRide}
                    className="flex-1 bg-success-500"
                    disabled={updating}
                  />
                </>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default ActiveRide;
