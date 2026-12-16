import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import CustomButton from "@/components/customButton";
import { fetchAPI } from "@/lib/fetch";
import { useTheme } from "@/lib/ThemeContext";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";

const RATING_LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent"];

const RateRide = () => {
  const { getToken } = useAuth();
  const { isDark } = useTheme();
  const params = useLocalSearchParams<{
    ride_id?: string;
    driver_name?: string;
    origin_address?: string;
    destination_address?: string;
  }>();

  const rideId = Number(params.ride_id);
  const driverName = params.driver_name || "your driver";

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (rating < 1) {
      Alert.alert("Rating required", "Please select a star rating first.");
      return;
    }
    if (!rideId || isNaN(rideId)) {
      Alert.alert("Error", "Missing ride information.");
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/ratings",
        {
          method: "POST",
          body: JSON.stringify({ ride_id: rideId, rating, comment: comment.trim() }),
        },
        token,
      );
      Alert.alert("Thanks!", "Your rating helps keep Celer rides safe and reliable.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e) {
      const message = (e as Error).message || "Could not submit your rating.";
      Alert.alert("Error", message);
    } finally {
      setSubmitting(false);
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
          {...a11yHeader("Rate your ride")}
        >
          Rate your ride
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView className="px-5" showsVerticalScrollIndicator={false}>
          <View className="mt-6 items-center rounded-2xl border border-slate-200 bg-white p-6 dark:border-dark-border dark:bg-dark-card">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-900/30">
              <Ionicons name="person" size={30} color="#0286FF" />
            </View>
            <Text className="mt-3 font-JakartaBold text-lg text-slate-900 dark:text-dark-text">
              How was your ride with {driverName}?
            </Text>
            {params.origin_address && params.destination_address ? (
              <Text
                className="mt-1 text-center font-JakartaMedium text-xs text-slate-500 dark:text-dark-text-secondary"
                {...a11y(`Trip from ${params.origin_address} to ${params.destination_address}`)}
              >
                {params.origin_address} → {params.destination_address}
              </Text>
            ) : null}

            <View className="mt-6 flex-row gap-3">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= rating;
                return (
                  <TouchableOpacity
                    key={star}
                    onPress={() => setRating(star)}
                    activeOpacity={0.7}
                    {...a11yButton(
                      `${star} star${star > 1 ? "s" : ""}`,
                      RATING_LABELS[star],
                      false,
                      active,
                    )}
                  >
                    <Ionicons
                      name={active ? "star" : "star-outline"}
                      size={38}
                      color={active ? "#F59E0B" : isDark ? "#636366" : "#CBD5E1"}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text className="mt-2 h-5 font-JakartaMedium text-sm text-amber-600 dark:text-amber-400">
              {RATING_LABELS[rating]}
            </Text>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="mb-2 font-JakartaBold text-sm uppercase tracking-wider text-slate-400 dark:text-dark-text-secondary">
              Leave a comment (optional)
            </Text>
            <TextInput
              value={comment}
              onChangeText={setComment}
              multiline
              maxLength={500}
              placeholder="Tell us about your experience..."
              placeholderTextColor={isDark ? "#6B7280" : "#9CA3AF"}
              className="min-h-[100px] rounded-xl bg-slate-50 p-3 font-JakartaMedium text-sm text-slate-900 dark:bg-dark-bg dark:text-dark-text"
              textAlignVertical="top"
              accessibilityLabel="Rating comment"
            />
            <Text className="mt-1 self-end font-JakartaMedium text-xs text-slate-400">
              {comment.length}/500
            </Text>
          </View>

          <View className="my-6">
            <CustomButton
              title={submitting ? "Submitting..." : "Submit Rating"}
              onPress={handleSubmit}
              disabled={submitting || rating < 1}
            />
            {submitting && <ActivityIndicator size="small" color="#0286FF" className="mt-2" />}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default RateRide;
