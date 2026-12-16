import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@clerk/clerk-expo";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";
import { useTheme } from "@/lib/ThemeContext";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { formatDate } from "@/lib/utils";
import { CURRENCY_SYMBOL } from "@/constants";
import { Promotion } from "@/types/type";

const Promotions = () => {
  const { isDark } = useTheme();
  const { getToken, isLoaded } = useAuth();

  const {
    data: promotions,
    loading,
    error,
    refetch,
  } = useFetch<Promotion[]>("/(api)/promotions", getToken, isLoaded);

  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);

  const promoList = promotions ?? [];

  const walletSummary = useMemo(() => {
    const flatTotal = promoList
      .filter((promo) => promo.discount_type === "flat")
      .reduce((sum, promo) => sum + Number(promo.discount_value), 0);
    const bestPercent = promoList
      .filter((promo) => promo.discount_type === "percent")
      .reduce((best, promo) => Math.max(best, Number(promo.discount_value)), 0);
    return { flatTotal, bestPercent };
  }, [promoList]);

  const toggleFavorite = (code: string) => {
    setFavorites((prev) =>
      prev.includes(code) ? prev.filter((fav) => fav !== code) : [...prev, code],
    );
  };

  const applyCode = async (rawCode?: string) => {
    const code = (rawCode ?? promoCode).trim().toUpperCase();
    if (!code) {
      Alert.alert("Promo code", "Enter a code first.");
      return;
    }
    if (applying) return;
    setApplying(true);
    try {
      const token = await getToken();
      const result = await fetchAPI(
        `/(api)/promotions?code=${encodeURIComponent(code)}`,
        undefined,
        token,
      );
      if (result?.data) {
        setPromoCode(code);
        setAppliedPromo(code);
        Alert.alert(
          "Promo applied",
          `${result.data.title}. Use it at payment to save on your next completed ride.`,
        );
      } else {
        Alert.alert("Invalid code", "This promo code is not available.");
      }
    } catch (e) {
      setAppliedPromo(null);
      Alert.alert("Invalid code", (e as Error).message || "This promo code is not available.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      <View className="flex-row items-center border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
        <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
          <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
        </TouchableOpacity>
        <Text
          className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
          {...a11yHeader("Promotions")}
        >
          Promotions
        </Text>
      </View>

      <ScrollView
        className="px-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={refetch}
            tintColor="#0286FF"
            colors={["#0286FF"]}
          />
        }
      >
        <View className="mt-5 rounded-2xl bg-emerald-600 p-4 dark:bg-emerald-700">
          <Text className="font-JakartaBold text-white">Savings Wallet</Text>
          <Text className="mt-1 text-xs text-emerald-100">Available right now</Text>
          <Text className="mt-1 font-JakartaBold text-2xl text-white">
            {walletSummary.bestPercent > 0
              ? `Up to ${walletSummary.bestPercent}% off`
              : `${CURRENCY_SYMBOL}${walletSummary.flatTotal.toFixed(2)} in offers`}
          </Text>
          <Text className="mt-1 text-xs text-emerald-100">
            {promoList.length} active offer{promoList.length === 1 ? "" : "s"} available now.
          </Text>
        </View>

        <View className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
            Have a promo code?
          </Text>
          <View className="mt-3 flex-row">
            <TextInput
              value={promoCode}
              onChangeText={setPromoCode}
              placeholder="Enter code"
              placeholderTextColor="#8E8E93"
              autoCapitalize="characters"
              autoCorrect={false}
              className="flex-1 rounded-l-xl border border-slate-200 bg-slate-50 px-3 py-3 text-black dark:border-dark-border dark:bg-dark-bg dark:text-dark-text"
              accessibilityLabel="Promo code"
            />
            <TouchableOpacity
              onPress={() => applyCode()}
              disabled={applying}
              className="items-center justify-center rounded-r-xl bg-slate-900 px-4 dark:bg-primary-500"
              {...a11yButton("Apply promo code", undefined, applying)}
            >
              {applying ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="font-JakartaMedium text-white">Apply</Text>
              )}
            </TouchableOpacity>
          </View>
          {appliedPromo && (
            <Text className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
              {appliedPromo} is ready to use at payment.
            </Text>
          )}
        </View>

        <Text className="mb-2 mt-5 font-JakartaMedium text-xs text-slate-600 dark:text-dark-text-secondary">
          AVAILABLE OFFERS
        </Text>

        {error && (
          <View className="mb-3 rounded-xl bg-red-50 p-4 dark:bg-red-900/20">
            <Text className="text-center font-JakartaMedium text-red-600 dark:text-red-400">
              {error}
            </Text>
            <TouchableOpacity onPress={refetch} className="mt-2">
              <Text className="text-center font-JakartaBold text-primary-500">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && promoList.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-100 bg-white py-10 dark:border-dark-border dark:bg-dark-card">
            <Ionicons name="pricetags-outline" size={40} color="#94a3b8" />
            <Text className="mt-3 font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
              No promotions available right now.
            </Text>
          </View>
        ) : (
          promoList.map((promo) => (
            <View
              key={promo.id}
              className="mb-3 rounded-2xl border border-emerald-100 bg-white p-4 dark:border-emerald-900/30 dark:bg-dark-card"
              {...a11y(
                `${promo.title} - ${promo.discount_type === "percent" ? `${promo.discount_value}% off` : `${CURRENCY_SYMBOL}${promo.discount_value} off`}`,
              )}
            >
              <View className="flex-row justify-between">
                <View className="flex-1 pr-3">
                  <Text className="font-JakartaBold text-slate-900 dark:text-dark-text">
                    {promo.title}
                  </Text>
                  <Text className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                    Expires {formatDate(promo.expires_at)}
                    {Number(promo.min_fare) > 0
                      ? ` · Min fare ${CURRENCY_SYMBOL}${promo.min_fare}`
                      : ""}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => toggleFavorite(promo.code)}
                  {...a11yButton(
                    favorites.includes(promo.code) ? "Remove from favorites" : "Add to favorites",
                  )}
                >
                  <Ionicons
                    name={favorites.includes(promo.code) ? "heart" : "heart-outline"}
                    size={20}
                    color={favorites.includes(promo.code) ? "#ef4444" : "#64748b"}
                  />
                </TouchableOpacity>
              </View>
              <View className="mt-3 flex-row items-center justify-between">
                <Text className="text-sm text-slate-700 dark:text-dark-text-secondary">
                  Code: <Text className="font-JakartaBold dark:text-dark-text">{promo.code}</Text>
                </Text>
                <Text className="font-JakartaBold text-emerald-700 dark:text-emerald-400">
                  {promo.discount_type === "percent"
                    ? `${promo.discount_value}% off`
                    : `${CURRENCY_SYMBOL}${promo.discount_value} off`}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setPromoCode(promo.code);
                  applyCode(promo.code);
                }}
                className="mt-3 items-center rounded-xl border border-emerald-200 bg-emerald-50 py-2 dark:border-emerald-700/30 dark:bg-emerald-900/20"
                {...a11yButton(`Use ${promo.code} offer`)}
              >
                <Text className="font-JakartaMedium text-emerald-700 dark:text-emerald-400">
                  Use this offer
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default Promotions;
