import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppModal } from "@/components/AppModal";
import { CURRENCY_SYMBOL } from "@/constants";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { canCancelRide, canPayRide, isActiveRideStatus } from "@/lib/ride-status";
import { useTheme } from "@/lib/ThemeContext";
import { formatDate, formatTime } from "@/lib/utils";
import { Ride } from "@/types/type";
import { useLocationStore } from "@/store";
import { a11yButton, a11yHeader } from "@/lib/accessibility";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const STATUS_META: Record<string, { label: string; dot: string; chip: string; text: string }> = {
  requested: {
    label: "Requested",
    dot: "#F59E0B",
    chip: "bg-amber-100 dark:bg-amber-900/30",
    text: "text-amber-700 dark:text-amber-400",
  },
  accepted: {
    label: "Driver assigned",
    dot: "#0286FF",
    chip: "bg-primary-100 dark:bg-primary-900/30",
    text: "text-primary-700 dark:text-primary-300",
  },
  arrived: {
    label: "Driver arrived",
    dot: "#0286FF",
    chip: "bg-primary-100 dark:bg-primary-900/30",
    text: "text-primary-700 dark:text-primary-300",
  },
  in_progress: {
    label: "In progress",
    dot: "#6366F1",
    chip: "bg-indigo-100 dark:bg-indigo-900/30",
    text: "text-indigo-700 dark:text-indigo-400",
  },
  completed: {
    label: "Completed",
    dot: "#10B981",
    chip: "bg-emerald-100 dark:bg-emerald-900/30",
    text: "text-emerald-700 dark:text-emerald-400",
  },
  canceled: {
    label: "Canceled",
    dot: "#94A3B8",
    chip: "bg-slate-200 dark:bg-dark-border",
    text: "text-slate-600 dark:text-dark-text-secondary",
  },
};

const StatusChip = ({ status }: { status: string }) => {
  const meta = STATUS_META[status] ?? {
    label: status,
    dot: "#94A3B8",
    chip: "bg-slate-200",
    text: "text-slate-600",
  };
  return (
    <View className={`flex-row items-center rounded-full px-2.5 py-1 ${meta.chip}`}>
      <View className="mr-1.5 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.dot }} />
      <Text className={`font-JakartaBold text-[10px] ${meta.text}`}>{meta.label}</Text>
    </View>
  );
};

const PaymentChip = ({ paid }: { paid: boolean }) => (
  <View
    className={`rounded-full px-2 py-0.5 ${
      paid ? "bg-emerald-50 dark:bg-emerald-900/20" : "bg-amber-50 dark:bg-amber-900/20"
    }`}
  >
    <Text
      className={`font-JakartaBold text-[10px] ${
        paid ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
      }`}
    >
      {paid ? "Paid" : "Unpaid"}
    </Text>
  </View>
);

const ActionPill = ({
  icon,
  label,
  onPress,
  tone = "neutral",
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: "primary" | "success" | "amber" | "neutral" | "muted";
  disabled?: boolean;
}) => {
  const tones = {
    primary: {
      bg: "bg-primary-100 dark:bg-primary-900/30",
      text: "text-primary-600 dark:text-primary-400",
      color: "#0286FF",
    },
    success: {
      bg: "bg-emerald-100 dark:bg-emerald-900/30",
      text: "text-emerald-600 dark:text-emerald-400",
      color: "#10B981",
    },
    amber: {
      bg: "bg-amber-100 dark:bg-amber-900/30",
      text: "text-amber-600 dark:text-amber-400",
      color: "#D97706",
    },
    neutral: {
      bg: "bg-slate-100 dark:bg-dark-card",
      text: "text-slate-600 dark:text-dark-text-secondary",
      color: "#64748B",
    },
    muted: {
      bg: "bg-slate-100 dark:bg-dark-card",
      text: "text-slate-400 dark:text-dark-text-tertiary",
      color: "#94A3B8",
    },
  }[tone];

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      className={`flex-row items-center rounded-full px-3 py-1.5 ${tones.bg} ${disabled ? "opacity-60" : ""}`}
      {...a11yButton(label, undefined, disabled)}
    >
      <Ionicons name={icon} size={13} color={tones.color} />
      <Text className={`ml-1 font-JakartaSemiBold text-[11px] ${tones.text}`}>{label}</Text>
    </TouchableOpacity>
  );
};

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <View className="flex-row items-center justify-between border-b border-slate-100 py-2.5 dark:border-dark-border">
    <Text className="font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary">
      {label}
    </Text>
    <Text
      className="max-w-[65%] text-right font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text"
      numberOfLines={2}
    >
      {value}
    </Text>
  </View>
);

const Rides = () => {
  const { getToken, isLoaded } = useAuth();
  const { isDark } = useTheme();

  const {
    data: rides,
    loading,
    refetch,
    error,
  } = useFetch<Ride[]>("/(api)/ride?limit=20", getToken, isLoaded);

  const { data: activeRide, refetch: refetchActive } = useFetch<Ride | null>(
    "/(api)/ride?active=true",
    getToken,
    isLoaded,
  );

  const { data: ratings, refetch: refetchRatings } = useFetch<{ ride_id: number }[]>(
    "/(api)/ratings",
    getToken,
    isLoaded,
  );

  const ratedRideIds = useMemo(
    () => new Set((ratings ?? []).map((rating) => rating.ride_id)),
    [ratings],
  );

  const [refreshing, setRefreshing] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [detailRide, setDetailRide] = useState<Ride | null>(null);
  const firstFocus = useRef(true);

  const refreshAll = useCallback(async () => {
    await Promise.all([refetch(), refetchActive(), refetchRatings()]);
  }, [refetch, refetchActive, refetchRatings]);

  useFocusEffect(
    useCallback(() => {
      if (!isLoaded) return;
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refreshAll();
    }, [isLoaded, refreshAll]),
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  }, [refreshAll]);

  const cancelRide = (ride: Ride) => {
    Alert.alert("Cancel ride", "Are you sure you want to cancel this ride?", [
      { text: "No", style: "cancel" },
      {
        text: "Cancel ride",
        style: "destructive",
        onPress: async () => {
          if (canceling) return;
          setCanceling(true);
          try {
            const token = await getToken();
            await fetchAPI(`/(api)/ride?ride_id=${ride.ride_id}`, { method: "DELETE" }, token);
            await refreshAll();
          } catch (e) {
            Alert.alert("Error", (e as Error).message || "Could not cancel ride.");
          } finally {
            setCanceling(false);
          }
        },
      },
    ]);
  };

  const openTrack = (ride: Ride) => router.push(`/(root)/track-ride?ride_id=${ride.ride_id}`);
  const openPay = (ride: Ride) =>
    router.push(`/(root)/payment?rideData=${encodeURIComponent(JSON.stringify(ride))}`);
  const openRate = (ride: Ride) =>
    router.push({
      pathname: "/(root)/rate-ride",
      params: {
        ride_id: String(ride.ride_id),
        driver_name: ride.driver ? `${ride.driver.first_name} ${ride.driver.last_name}` : "",
        origin_address: ride.origin_address,
        destination_address: ride.destination_address,
      },
    });
  const rebook = (ride: Ride) => {
    useLocationStore.getState().setDestinationLocation({
      latitude: ride.destination_latitude,
      longitude: ride.destination_longitude,
      address: ride.destination_address,
    });
    router.push("/(root)/(tabs)/home");
  };

  const recentRides = useMemo(
    () => (rides ?? []).filter((ride) => ride.ride_id !== activeRide?.ride_id),
    [rides, activeRide],
  );

  const activeLabel = activeRide
    ? activeRide.ride_status === "requested"
      ? "Finding a driver"
      : activeRide.ride_status === "accepted"
        ? "Driver on the way"
        : activeRide.ride_status === "arrived"
          ? "Driver has arrived"
          : "Ride in progress"
    : "";

  const renderActions = (ride: Ride, closeDetail = false) => {
    const run = (action: () => void) => () => {
      if (closeDetail) setDetailRide(null);
      action();
    };

    return (
      <View className="mt-2 flex-row flex-wrap gap-2">
        {isActiveRideStatus(ride.ride_status) && (
          <ActionPill
            icon="navigate-outline"
            label="Track"
            tone="primary"
            onPress={run(() => openTrack(ride))}
          />
        )}
        {canPayRide(ride) && (
          <ActionPill
            icon="card-outline"
            label="Pay"
            tone="success"
            onPress={run(() => openPay(ride))}
          />
        )}
        {ride.ride_status === "completed" &&
          (ratedRideIds.has(ride.ride_id) ? (
            <ActionPill icon="star" label="Rated" tone="muted" onPress={() => {}} disabled />
          ) : (
            <ActionPill
              icon="star-outline"
              label="Rate"
              tone="amber"
              onPress={run(() => openRate(ride))}
            />
          ))}
        {!isActiveRideStatus(ride.ride_status) && (
          <ActionPill
            icon="repeat-outline"
            label="Rebook"
            tone="neutral"
            onPress={run(() => rebook(ride))}
          />
        )}
      </View>
    );
  };

  const renderRide = ({ item }: { item: Ride }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => setDetailRide(item)}
      className="mx-5 mb-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card"
      {...a11yButton(
        `Ride from ${item.origin_address} to ${item.destination_address}`,
        "Open ride details",
      )}
    >
      <View className="flex-row items-center justify-between">
        <StatusChip status={item.ride_status} />
        <Text className="font-JakartaMedium text-[10px] text-slate-400 dark:text-dark-text-tertiary">
          {formatDate(item.created_at)}
        </Text>
      </View>

      <View className="mt-3 flex-row">
        <View className="mr-3 items-center pt-1">
          <View className="h-2.5 w-2.5 rounded-full bg-primary-500" />
          <View className="my-1 h-5 w-px bg-slate-200 dark:bg-dark-border" />
          <View className="h-2.5 w-2.5 rounded-full bg-slate-400" />
        </View>
        <View className="flex-1">
          <Text
            className="font-JakartaMedium text-sm text-slate-800 dark:text-dark-text"
            numberOfLines={1}
          >
            {item.origin_address}
          </Text>
          <Text
            className="mt-2.5 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text"
            numberOfLines={1}
          >
            {item.destination_address}
          </Text>
        </View>
      </View>

      <View className="mt-2 flex-row items-center justify-between border-t border-slate-100 pt-2.5 dark:border-dark-border">
        <View className="flex-row items-center">
          <Text className="font-JakartaExtraBold text-base text-slate-900 dark:text-dark-text">
            {CURRENCY_SYMBOL}
            {Number(item.fare_price).toFixed(2)}
          </Text>
          <View className="ml-2">
            <PaymentChip paid={item.payment_status === "paid"} />
          </View>
        </View>
        {item.driver && (
          <Text
            className="ml-2 font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary"
            numberOfLines={1}
          >
            {item.driver.first_name} {item.driver.last_name}
          </Text>
        )}
      </View>

      {renderActions(item)}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1 bg-general-500 dark:bg-dark-bg">
      <View className="flex-row items-end justify-between px-5 pb-3 pt-5">
        <View>
          <Text
            className="font-JakartaExtraBold text-2xl text-black dark:text-dark-text"
            {...a11yHeader("Your rides")}
          >
            Your rides
          </Text>
          <Text className="mt-1 font-JakartaMedium text-sm text-general-200 dark:text-dark-text-secondary">
            Track, pay and rate your trips
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push("/(root)/ride-history")}
          className="flex-row items-center pb-1"
          {...a11yButton("View all rides", "Open the full ride history")}
        >
          <Text className="font-JakartaSemiBold text-sm text-primary-500">View all</Text>
          <Ionicons name="chevron-forward" size={14} color="#0286FF" />
        </TouchableOpacity>
      </View>

      {/* Active ride */}
      {activeRide && (
        <View className="mx-5 mb-3 rounded-3xl bg-primary-500 p-4">
          <View className="flex-row items-center justify-between">
            <Text className="font-JakartaBold text-[10px] uppercase tracking-widest text-white/70">
              Active ride
            </Text>
            <View className="rounded-full bg-white/20 px-2.5 py-1">
              <Text className="font-JakartaBold text-[10px] text-white">{activeLabel}</Text>
            </View>
          </View>
          <Text
            className="mt-2 font-JakartaBold text-lg text-white"
            numberOfLines={1}
            {...a11yHeader(`Active ride to ${activeRide.destination_address}`)}
          >
            {activeRide.destination_address}
          </Text>
          {activeRide.driver && (
            <Text className="mt-0.5 font-JakartaMedium text-xs text-white/80">
              {activeRide.driver.first_name} {activeRide.driver.last_name} · {CURRENCY_SYMBOL}
              {Number(activeRide.fare_price).toFixed(2)}
            </Text>
          )}
          <View className="mt-3 flex-row gap-2">
            <TouchableOpacity
              onPress={() => openTrack(activeRide)}
              className="flex-1 flex-row items-center justify-center rounded-full bg-white py-2.5"
              {...a11yButton("Track ride", "Open live tracking")}
            >
              <Ionicons name="navigate" size={14} color="#0286FF" />
              <Text className="ml-1.5 font-JakartaBold text-sm text-primary-500">Track</Text>
            </TouchableOpacity>
            {canCancelRide(activeRide) && (
              <TouchableOpacity
                onPress={() => cancelRide(activeRide)}
                disabled={canceling}
                className="flex-1 items-center justify-center rounded-full border border-white/40 py-2.5"
                {...a11yButton("Cancel ride", undefined, canceling)}
              >
                <Text className="font-JakartaBold text-sm text-white">Cancel</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      <FlatList
        data={recentRides}
        keyExtractor={(item) => String(item.ride_id)}
        renderItem={renderRide}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#0286FF"
            colors={["#0286FF"]}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View className="items-center py-16" accessibilityLabel="Loading rides">
              <ActivityIndicator size="large" color="#0286FF" />
              <Text className="mt-3 font-JakartaMedium text-sm text-general-200 dark:text-dark-text-secondary">
                Loading rides...
              </Text>
            </View>
          ) : error ? (
            <View className="mx-5 items-center rounded-2xl bg-red-50 p-5 dark:bg-red-900/20">
              <Ionicons name="cloud-offline-outline" size={32} color="#EF4444" />
              <Text className="mt-2 text-center font-JakartaMedium text-sm text-red-600 dark:text-red-400">
                {error}
              </Text>
              <TouchableOpacity
                onPress={refetch}
                className="mt-3 rounded-full bg-primary-500 px-5 py-2"
              >
                <Text className="font-JakartaBold text-xs text-white">Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View className="items-center px-5 py-16">
              <Ionicons name="receipt-outline" size={44} color="#94a3b8" />
              <Text className="mt-3 font-JakartaBold text-base text-slate-700 dark:text-dark-text">
                No past rides yet
              </Text>
              <Text className="mt-1 text-center font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
                Book a ride and it will show up here.
              </Text>
            </View>
          )
        }
      />

      {/* Ride details */}
      <AppModal visible={!!detailRide} onClose={() => setDetailRide(null)}>
        <View className="rounded-t-3xl bg-white p-5 pb-8 dark:bg-dark-card">
          <View className="flex-row items-center justify-between">
            <Text className="font-JakartaBold text-lg text-slate-900 dark:text-dark-text">
              Ride details
            </Text>
            <TouchableOpacity onPress={() => setDetailRide(null)} {...a11yButton("Close")}>
              <Ionicons name="close" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
            </TouchableOpacity>
          </View>

          {detailRide && (
            <>
              <View className="mt-3 flex-row items-center justify-between">
                <StatusChip status={detailRide.ride_status} />
                <PaymentChip paid={detailRide.payment_status === "paid"} />
              </View>

              <View className="mt-4 rounded-2xl bg-slate-50 p-3 dark:bg-dark-bg">
                <View className="flex-row items-start">
                  <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary-500" />
                  <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text">
                    {detailRide.origin_address}
                  </Text>
                </View>
                <View className="my-1 ml-[4px] h-4 border-l border-dashed border-slate-300 dark:border-dark-border" />
                <View className="flex-row items-start">
                  <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-slate-400" />
                  <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text">
                    {detailRide.destination_address}
                  </Text>
                </View>
              </View>

              <View className="mt-3">
                <InfoRow label="Ride ID" value={`#${detailRide.ride_id}`} />
                <InfoRow label="Date" value={formatDate(detailRide.created_at)} />
                <InfoRow label="Duration" value={formatTime(detailRide.ride_time)} />
                <InfoRow
                  label="Fare"
                  value={`${CURRENCY_SYMBOL}${Number(detailRide.fare_price).toFixed(2)}`}
                />
                <InfoRow
                  label="Driver"
                  value={
                    detailRide.driver
                      ? `${detailRide.driver.first_name} ${detailRide.driver.last_name}`
                      : "Not assigned"
                  }
                />
              </View>

              {renderActions(detailRide, true)}
            </>
          )}
        </View>
      </AppModal>
    </SafeAreaView>
  );
};

export default Rides;
