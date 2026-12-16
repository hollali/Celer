import { router } from "expo-router";
import { useAuth } from "@clerk/clerk-expo";
import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "@/lib/ThemeContext";
import { useFetch } from "@/lib/fetch";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";

const DriverPending = () => {
  const { isDark } = useTheme();
  const { getToken, isLoaded } = useAuth();

  const { data: application } = useFetch<{ document_status?: string | null }>(
    "/(api)/driver-ride?action=check_status",
    getToken,
    isLoaded,
  );

  const documentStatus = application?.document_status;
  const documentMeta =
    documentStatus === "verified"
      ? {
          title: "Documents verified",
          description: "Your licence and vehicle documents passed automated checks.",
          icon: "shield-checkmark-outline" as const,
          color: "#10B981",
          bg: "bg-emerald-50 dark:bg-emerald-900/20",
        }
      : documentStatus === "needs_review"
        ? {
            title: "Documents need review",
            description: "Some details didn't match. Our team will review them manually.",
            icon: "alert-circle-outline" as const,
            color: "#F59E0B",
            bg: "bg-amber-50 dark:bg-amber-900/20",
          }
        : {
            title: "Documents under review",
            description: "A human reviewer will check your licence and vehicle documents.",
            icon: "document-text-outline" as const,
            color: "#64748B",
            bg: "bg-slate-100 dark:bg-dark-card",
          };

  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-dark-bg">
      <View className="flex-1 items-center justify-center px-8">
        <View className="mb-6 h-24 w-24 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
          <Ionicons name="hourglass-outline" size={48} color="#F59E0B" />
        </View>

        <Text
          className="text-center font-JakartaExtraBold text-2xl text-slate-900 dark:text-dark-text"
          {...a11yHeader("Application Under Review")}
        >
          Application Under Review
        </Text>

        <Text
          className="mt-3 text-center font-JakartaMedium text-base leading-6 text-slate-500 dark:text-dark-text-secondary"
          {...a11y(
            "Your driver application has been submitted and is being reviewed. This usually takes 1-2 business days. We'll notify you once your application is approved.",
          )}
        >
          Your driver application has been submitted and is being reviewed. This usually takes 1-2
          business days.
          {"\n\n"}
          We'll notify you once your application is approved.
        </Text>

        <View className={`mt-6 w-full flex-row items-center rounded-2xl p-4 ${documentMeta.bg}`}>
          <Ionicons name={documentMeta.icon} size={20} color={documentMeta.color} />
          <View className="ml-3 flex-1">
            <Text className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text">
              {documentMeta.title}
            </Text>
            <Text className="mt-0.5 text-xs text-slate-500 dark:text-dark-text-secondary">
              {documentMeta.description}
            </Text>
          </View>
        </View>

        <View className="mt-8 w-full gap-3">
          <TouchableOpacity
            onPress={() => router.replace("/(root)/(tabs)/home")}
            activeOpacity={0.8}
            className="items-center rounded-full bg-primary-500 py-4"
            {...a11yButton("Back to Riding", "Return to the rider home screen")}
          >
            <Text className="font-JakartaBold text-base text-white">Back to Riding</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.8}
            className="items-center rounded-full border border-slate-200 py-4 dark:border-dark-border"
            {...a11yButton("Go Back", "Return to previous screen")}
          >
            <Text className="font-JakartaBold text-base text-slate-700 dark:text-dark-text">
              Go Back
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default DriverPending;
