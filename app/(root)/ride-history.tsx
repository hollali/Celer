import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppModal } from "@/components/AppModal";
import { CURRENCY_SYMBOL } from "@/constants";
import { a11yButton, a11yHeader } from "@/lib/accessibility";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { canPayRide, isActiveRideStatus } from "@/lib/ride-status";
import { useTheme } from "@/lib/ThemeContext";
import { formatDate, formatTime } from "@/lib/utils";
import { Ride } from "@/types/type";
import { useLocationStore } from "@/store";

const PAGE_SIZE = 50;
const FILTERS = ["All", "Active", "Completed", "Canceled"] as const;
type Filter = (typeof FILTERS)[number];
type IconName = React.ComponentProps<typeof Ionicons>["name"];

interface RideSummary {
  total_spend: number;
  active_count: number;
}

interface RidePage {
  data: Ride[];
  pagination?: { total: number };
  summary?: RideSummary;
}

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
  const meta =
    STATUS_META[status] ??
    ({ label: status, dot: "#94A3B8", chip: "bg-slate-200", text: "text-slate-600" } as const);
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

const TONES = {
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
} as const;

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
  tone?: keyof typeof TONES;
  disabled?: boolean;
}) => {
  const style = TONES[tone];
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      className={`flex-row items-center rounded-full px-3 py-1.5 ${style.bg} ${disabled ? "opacity-60" : ""}`}
      {...a11yButton(label, undefined, disabled)}
    >
      <Ionicons name={icon} size={13} color={style.color} />
      <Text className={`ml-1 font-JakartaSemiBold text-[11px] ${style.text}`}>{label}</Text>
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

const RideHistory = () => {
  const { getToken, isLoaded } = useAuth();
  const { isDark } = useTheme();

  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [rides, setRides] = useState<Ride[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<RideSummary>({ total_spend: 0, active_count: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRide, setSelectedRide] = useState<Ride | null>(null);

  const { data: ratings, refetch: refetchRatings } = useFetch<{ ride_id: number }[]>(
    "/(api)/ratings",
    getToken,
    isLoaded,
  );
  const ratedRideIds = useMemo(
    () => new Set((ratings ?? []).map((rating) => rating.ride_id)),
    [ratings],
  );

  const load = useCallback(
    async (pageToLoad: number, mode: "initial" | "refresh" | "more" | "silent") => {
      // Silent refresh: merge updated rows in place so the list doesn't jump.
      if (mode === "silent") {
        try {
          const token = await getToken();
          const result = (await fetchAPI(
            `/(api)/ride?page=1&limit=${PAGE_SIZE}`,
            undefined,
            token,
          )) as RidePage;
          const batch = result?.data ?? [];
          setRides((previous) => {
            const byId = new Map(previous.map((ride) => [ride.ride_id, ride]));
            for (const ride of batch) byId.set(ride.ride_id, ride);
            return Array.from(byId.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
            );
          });
          setTotal((previous) => result?.pagination?.total ?? previous);
          if (result?.summary) setSummary(result.summary);
        } catch {
          // Keep showing the current list.
        }
        return;
      }

      try {
        if (mode === "initial") setLoading(true);
        if (mode === "refresh") setRefreshing(true);
        if (mode === "more") setLoadingMore(true);

        const token = await getToken();
        const result = (await fetchAPI(
          `/(api)/ride?page=${pageToLoad}&limit=${PAGE_SIZE}`,
          undefined,
          token,
        )) as RidePage;

        const batch = result?.data ?? [];
        setRides((previous) => (pageToLoad === 1 ? batch : [...previous, ...batch]));
        setTotal(result?.pagination?.total ?? batch.length);
        if (result?.summary) setSummary(result.summary);
        setPage(pageToLoad);
        setError(null);
      } catch (e) {
        setError((e as Error).message || "Could not load your rides");
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [getToken],
  );

  useEffect(() => {
    if (isLoaded) load(1, "initial");
  }, [isLoaded, load]);

  // Refresh ratings and ride statuses when coming back from payment/rating.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (!isLoaded) return;
      refetchRatings();
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      load(1, "silent");
    }, [isLoaded, refetchRatings, load]),
  );

  const filteredRides = useMemo(() => {
    const text = query.trim().toLowerCase();
    return rides.filter((ride) => {
      const statusMatch =
        filter === "All" ||
        (filter === "Active" && isActiveRideStatus(ride.ride_status)) ||
        (filter === "Completed" && ride.ride_status === "completed") ||
        (filter === "Canceled" && ride.ride_status === "canceled");
      if (!statusMatch) return false;
      if (!text) return true;
      const haystack = [
        ride.origin_address,
        ride.destination_address,
        ride.driver?.first_name,
        ride.driver?.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(text);
    });
  }, [rides, filter, query]);

  const sections = useMemo(() => {
    const groups = new Map<string, Ride[]>();
    for (const ride of filteredRides) {
      const key = new Date(ride.created_at).toLocaleDateString("en-GH", {
        month: "long",
        year: "numeric",
      });
      const group = groups.get(key) ?? [];
      group.push(ride);
      groups.set(key, group);
    }
    return Array.from(groups, ([title, data]) => ({ title, data }));
  }, [filteredRides]);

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

  const handleEndReached = () => {
    if (!loadingMore && !loading && rides.length < total) {
      load(page + 1, "more");
    }
  };

  const renderActions = (ride: Ride) => (
    <View className="mt-3 flex-row flex-wrap gap-2">
      {isActiveRideStatus(ride.ride_status) && (
        <ActionPill
          icon="navigate-outline"
          label="Track"
          tone="primary"
          onPress={() => openTrack(ride)}
        />
      )}
      {canPayRide(ride) && (
        <ActionPill icon="card-outline" label="Pay" tone="success" onPress={() => openPay(ride)} />
      )}
      {ride.ride_status === "completed" &&
        (ratedRideIds.has(ride.ride_id) ? (
          <ActionPill icon="star" label="Rated" tone="muted" onPress={() => {}} disabled />
        ) : (
          <ActionPill
            icon="star-outline"
            label="Rate"
            tone="amber"
            onPress={() => openRate(ride)}
          />
        ))}
      {!isActiveRideStatus(ride.ride_status) && (
        <ActionPill
          icon="repeat-outline"
          label="Rebook"
          tone="neutral"
          onPress={() => rebook(ride)}
        />
      )}
    </View>
  );

  const renderRide = ({ item }: { item: Ride }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => setSelectedRide(item)}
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
          <View className="my-1 h-6 w-px bg-slate-200 dark:bg-dark-border" />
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
            className="mt-3 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text"
            numberOfLines={1}
          >
            {item.destination_address}
          </Text>
        </View>
      </View>

      <View className="mt-3 flex-row items-center justify-between border-t border-slate-100 pt-3 dark:border-dark-border">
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

  const renderHeader = () => (
    <View className="pb-2">
      <View className="mx-5 mt-4 flex-row gap-3">
        <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <View className="flex-row items-center">
            <Ionicons name="wallet-outline" size={15} color="#10B981" />
            <Text className="ml-1.5 font-JakartaMedium text-[11px] uppercase text-slate-400 dark:text-dark-text-secondary">
              Total spent
            </Text>
          </View>
          <Text className="mt-1 font-JakartaExtraBold text-lg text-slate-900 dark:text-dark-text">
            {CURRENCY_SYMBOL}
            {Number(summary.total_spend).toFixed(2)}
          </Text>
        </View>
        <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <View className="flex-row items-center">
            <Ionicons name="pulse-outline" size={15} color="#0286FF" />
            <Text className="ml-1.5 font-JakartaMedium text-[11px] uppercase text-slate-400 dark:text-dark-text-secondary">
              Active rides
            </Text>
          </View>
          <Text className="mt-1 font-JakartaExtraBold text-lg text-slate-900 dark:text-dark-text">
            {summary.active_count}
          </Text>
        </View>
      </View>

      <View className="mx-5 mt-4 flex-row items-center rounded-xl border border-slate-200 bg-white px-3 dark:border-dark-border dark:bg-dark-card">
        <Ionicons name="search" size={16} color="#64748b" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search rides, places, drivers"
          placeholderTextColor="#8E8E93"
          className="flex-1 px-2 py-3 text-black dark:text-dark-text"
          accessibilityLabel="Search rides"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery("")} {...a11yButton("Clear search")}>
            <Ionicons name="close-circle" size={16} color="#94a3b8" />
          </TouchableOpacity>
        )}
      </View>

      <View className="mt-4 flex-row gap-2 px-5">
        {FILTERS.map((option) => {
          const active = filter === option;
          return (
            <TouchableOpacity
              key={option}
              onPress={() => setFilter(option)}
              className={`rounded-full border px-3 py-1.5 ${
                active
                  ? "border-slate-900 bg-slate-900 dark:border-primary-500 dark:bg-primary-500"
                  : "border-slate-200 bg-white dark:border-dark-border dark:bg-dark-card"
              }`}
              {...a11yButton(option, `Show ${option.toLowerCase()} rides`, false, active)}
            >
              <Text
                className={`font-JakartaMedium text-xs ${
                  active ? "text-white" : "text-slate-600 dark:text-dark-text-secondary"
                }`}
              >
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (loading) {
      return (
        <View className="items-center py-20" accessibilityLabel="Loading rides">
          <ActivityIndicator size="large" color="#0286FF" />
          <Text className="mt-3 font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
            Loading rides...
          </Text>
        </View>
      );
    }
    if (error) {
      return (
        <View className="mx-5 items-center rounded-2xl bg-red-50 p-5 dark:bg-red-900/20">
          <Ionicons name="cloud-offline-outline" size={32} color="#EF4444" />
          <Text className="mt-2 text-center font-JakartaMedium text-sm text-red-600 dark:text-red-400">
            {error}
          </Text>
          <TouchableOpacity
            onPress={() => load(1, "initial")}
            className="mt-3 rounded-full bg-primary-500 px-5 py-2"
            {...a11yButton("Retry", "Try loading rides again")}
          >
            <Text className="font-JakartaBold text-xs text-white">Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    const filtered = filter !== "All" || query.trim().length > 0;
    return (
      <View className="items-center px-5 py-16">
        <Ionicons name="receipt-outline" size={44} color="#94a3b8" />
        <Text className="mt-3 font-JakartaBold text-base text-slate-700 dark:text-dark-text">
          {filtered ? "No rides match your filters" : "No rides yet"}
        </Text>
        <Text className="mt-1 text-center font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
          {filtered
            ? "Try a different status or search term."
            : "Book your first ride to see it here."}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      <View className="flex-row items-center border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
        <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
          <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
        </TouchableOpacity>
        <Text
          className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
          {...a11yHeader("Ride History")}
        >
          Ride History
        </Text>
        <Text className="ml-auto font-JakartaMedium text-xs text-slate-400 dark:text-dark-text-tertiary">
          {total} ride{total === 1 ? "" : "s"}
        </Text>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.ride_id)}
        renderItem={renderRide}
        renderSectionHeader={({ section }) => (
          <Text className="mx-5 mb-2 mt-3 font-JakartaBold text-xs uppercase tracking-widest text-slate-400 dark:text-dark-text-secondary">
            {section.title}
          </Text>
        )}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator size="small" color="#0286FF" className="mb-6 mt-2" />
          ) : (
            <View className="h-10" />
          )
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(1, "refresh")}
            tintColor="#0286FF"
            colors={["#0286FF"]}
          />
        }
        contentContainerStyle={{ paddingBottom: 32 }}
      />

      {/* Ride details */}
      <AppModal visible={!!selectedRide} onClose={() => setSelectedRide(null)}>
        <View className="max-h-[85%] rounded-t-3xl bg-white p-5 pb-8 dark:bg-dark-card">
          <View className="flex-row items-center justify-between">
            <Text className="font-JakartaBold text-lg text-slate-900 dark:text-dark-text">
              Ride details
            </Text>
            <TouchableOpacity onPress={() => setSelectedRide(null)} {...a11yButton("Close")}>
              <Ionicons name="close" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
            </TouchableOpacity>
          </View>

          {selectedRide && (
            <>
              <View className="mt-3 flex-row items-center justify-between">
                <StatusChip status={selectedRide.ride_status} />
                <PaymentChip paid={selectedRide.payment_status === "paid"} />
              </View>

              <View className="mt-4 rounded-2xl bg-slate-50 p-3 dark:bg-dark-bg">
                <View className="flex-row items-start">
                  <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary-500" />
                  <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text">
                    {selectedRide.origin_address}
                  </Text>
                </View>
                <View className="my-1 ml-[4px] h-4 border-l border-dashed border-slate-300 dark:border-dark-border" />
                <View className="flex-row items-start">
                  <View className="mt-1.5 h-2.5 w-2.5 rounded-full bg-slate-400" />
                  <Text className="ml-2 flex-1 font-JakartaMedium text-sm text-slate-800 dark:text-dark-text">
                    {selectedRide.destination_address}
                  </Text>
                </View>
              </View>

              <View className="mt-3">
                <InfoRow label="Ride ID" value={`#${selectedRide.ride_id}`} />
                <InfoRow label="Date" value={formatDate(selectedRide.created_at)} />
                <InfoRow label="Duration" value={formatTime(selectedRide.ride_time)} />
                <InfoRow
                  label="Fare"
                  value={`${CURRENCY_SYMBOL}${Number(selectedRide.fare_price).toFixed(2)}`}
                />
                <InfoRow
                  label="Driver"
                  value={
                    selectedRide.driver
                      ? `${selectedRide.driver.first_name} ${selectedRide.driver.last_name}`
                      : "Not assigned"
                  }
                />
                {selectedRide.completed_at && (
                  <InfoRow label="Completed" value={formatDate(selectedRide.completed_at)} />
                )}
              </View>

              <View className="mt-4 flex-row flex-wrap gap-2">
                {isActiveRideStatus(selectedRide.ride_status) && (
                  <ActionPill
                    icon="navigate-outline"
                    label="Track ride"
                    tone="primary"
                    onPress={() => {
                      const id = selectedRide.ride_id;
                      setSelectedRide(null);
                      router.push(`/(root)/track-ride?ride_id=${id}`);
                    }}
                  />
                )}
                {canPayRide(selectedRide) && (
                  <ActionPill
                    icon="card-outline"
                    label="Pay now"
                    tone="success"
                    onPress={() => {
                      const ride = selectedRide;
                      setSelectedRide(null);
                      openPay(ride);
                    }}
                  />
                )}
                {selectedRide.ride_status === "completed" &&
                  !ratedRideIds.has(selectedRide.ride_id) && (
                    <ActionPill
                      icon="star-outline"
                      label="Rate ride"
                      tone="amber"
                      onPress={() => {
                        const ride = selectedRide;
                        setSelectedRide(null);
                        openRate(ride);
                      }}
                    />
                  )}
                <ActionPill
                  icon="repeat-outline"
                  label="Rebook"
                  tone="neutral"
                  onPress={() => {
                    const ride = selectedRide;
                    setSelectedRide(null);
                    rebook(ride);
                  }}
                />
              </View>
            </>
          )}
        </View>
      </AppModal>
    </SafeAreaView>
  );
};

export default RideHistory;
