import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Share,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { a11y, a11yButton, a11ySwitch, a11yHeader } from "@/lib/accessibility";
import { useTheme } from "@/lib/ThemeContext";
import { fetchAPI, useFetch } from "@/lib/fetch";

const legalDocs = [
  {
    id: "privacy",
    title: "Privacy Policy",
    summary: "How Celer collects, uses, and protects your personal information.",
  },
  {
    id: "terms",
    title: "Terms of Service",
    summary: "Service rules, rider responsibilities, and dispute process details.",
  },
  {
    id: "cookies",
    title: "Cookie Preferences",
    summary: "Manage tracking technologies used for analytics and personalization.",
  },
  {
    id: "data-usage",
    title: "Data Usage",
    summary: "See what trip and location data is stored and for how long.",
  },
];

const Legal = () => {
  const { isDark } = useTheme();
  const { getToken, isLoaded, signOut } = useAuth();
  const [expanded, setExpanded] = useState<string | null>("privacy");
  const [analyticsConsent, setAnalyticsConsent] = useState(true);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: consents } = useFetch<{
    analytics_consent: boolean;
    marketing_consent: boolean;
  }>("/(api)/legal-consents", getToken, isLoaded);

  useEffect(() => {
    if (!consents) return;
    setAnalyticsConsent(Boolean(consents.analytics_consent));
    setMarketingConsent(Boolean(consents.marketing_consent));
  }, [consents]);

  const updateConsent = async (patch: {
    analytics_consent?: boolean;
    marketing_consent?: boolean;
  }) => {
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/legal-consents",
        { method: "PATCH", body: JSON.stringify(patch) },
        token,
      );
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not save your preference.");
    }
  };

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const token = await getToken();
      const [profile, rides, ratings, notifications, tickets] = await Promise.all([
        fetchAPI("/(api)/user", undefined, token),
        fetchAPI("/(api)/ride", undefined, token),
        fetchAPI("/(api)/ratings", undefined, token),
        fetchAPI("/(api)/notifications", undefined, token),
        fetchAPI("/(api)/support-tickets", undefined, token),
      ]);
      const payload = {
        exported_at: new Date().toISOString(),
        profile: profile?.data,
        rides: rides?.data,
        ratings: ratings?.data,
        notifications: notifications?.data,
        support_tickets: tickets?.data,
      };
      await Share.share({
        title: "My Celer data",
        message: JSON.stringify(payload, null, 2),
      });
    } catch (e) {
      Alert.alert("Export failed", (e as Error).message || "Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const deleteData = () => {
    Alert.alert(
      "Delete my data",
      "This permanently deletes your Celer profile, rides, messages, ratings and settings. You will be signed out. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (deleting) return;
            setDeleting(true);
            try {
              const token = await getToken();
              await fetchAPI("/(api)/user", { method: "DELETE" }, token);
              await signOut();
              router.replace("/(auth)/sign-in");
            } catch (e) {
              Alert.alert("Error", (e as Error).message || "Could not delete your data.");
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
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
          {...a11yHeader("Legal & Privacy")}
        >
          Legal & Privacy
        </Text>
      </View>

      <ScrollView className="px-5" showsVerticalScrollIndicator={false}>
        <View className="mt-5 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
            Legal Center
          </Text>
          <Text className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Last updated: March 10, 2026
          </Text>
          <Text className="mt-3 text-sm text-slate-600 dark:text-dark-text-secondary">
            Review your legal agreements and control data permissions in one place.
          </Text>
        </View>

        <View className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-dark-border dark:bg-dark-card">
          {legalDocs.map((doc, index) => {
            const isOpen = expanded === doc.id;
            return (
              <View key={doc.id}>
                <TouchableOpacity
                  className="flex-row items-center justify-between px-4 py-4"
                  onPress={() => setExpanded(isOpen ? null : doc.id)}
                  {...a11yButton(doc.title, isOpen ? "Collapse" : "Expand details")}
                >
                  <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                    {doc.title}
                  </Text>
                  <Ionicons
                    name={isOpen ? "chevron-up" : "chevron-forward"}
                    size={18}
                    color="#64748b"
                  />
                </TouchableOpacity>
                {isOpen && (
                  <View className="px-4 pb-4">
                    <Text className="text-sm leading-5 text-slate-600 dark:text-dark-text-secondary">
                      {doc.summary}
                    </Text>
                    <TouchableOpacity
                      className="mt-3 self-start rounded-full bg-slate-900 px-4 py-2 dark:bg-primary-500"
                      onPress={() =>
                        Alert.alert(doc.title, `${doc.summary}\n\nNeed the full document?`, [
                          { text: "Close", style: "cancel" },
                          {
                            text: "Email support",
                            onPress: () =>
                              Linking.openURL(
                                `mailto:legal@celer.app?subject=${encodeURIComponent(doc.title)}`,
                              ),
                          },
                        ])
                      }
                      {...a11yButton(`Read full ${doc.title} document`)}
                    >
                      <Text className="font-JakartaMedium text-xs text-white">
                        Read full document
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                {index !== legalDocs.length - 1 && (
                  <View className="h-px bg-slate-100 dark:bg-dark-border" />
                )}
              </View>
            );
          })}
        </View>

        <View className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-dark-border dark:bg-dark-card">
          <View className="flex-row items-center justify-between px-4 py-4">
            <View className="flex-1 pr-3">
              <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                Analytics consent
              </Text>
              <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">
                Help improve app performance and reliability.
              </Text>
            </View>
            <Switch
              value={analyticsConsent}
              onValueChange={(value) => {
                setAnalyticsConsent(value);
                updateConsent({ analytics_consent: value });
              }}
              {...a11ySwitch("Analytics consent", analyticsConsent)}
            />
          </View>
          <View className="h-px bg-slate-100 dark:bg-dark-border" />
          <View className="flex-row items-center justify-between px-4 py-4">
            <View className="flex-1 pr-3">
              <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                Marketing consent
              </Text>
              <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">
                Receive personalized promotions and updates.
              </Text>
            </View>
            <Switch
              value={marketingConsent}
              onValueChange={(value) => {
                setMarketingConsent(value);
                updateConsent({ marketing_consent: value });
              }}
              {...a11ySwitch("Marketing consent", marketingConsent)}
            />
          </View>
        </View>

        <View className="mb-8 mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <TouchableOpacity
            onPress={exportData}
            disabled={exporting}
            className="flex-row items-center justify-between rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-700/30 dark:bg-blue-900/20"
            {...a11yButton("Export my data", undefined, exporting)}
          >
            <Text className="font-JakartaMedium text-blue-700 dark:text-blue-400">
              {exporting ? "Preparing your data..." : "Export my data"}
            </Text>
            {exporting ? (
              <ActivityIndicator size="small" color="#1d4ed8" />
            ) : (
              <Ionicons name="download-outline" size={18} color="#1d4ed8" />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={deleteData}
            disabled={deleting}
            className="mt-3 flex-row items-center justify-between rounded-xl border border-red-100 bg-red-50 px-4 py-3 dark:border-red-700/30 dark:bg-red-900/20"
            {...a11yButton("Delete my data", undefined, deleting)}
          >
            <Text className="font-JakartaMedium text-red-700 dark:text-red-400">
              {deleting ? "Deleting..." : "Delete my data"}
            </Text>
            {deleting ? (
              <ActivityIndicator size="small" color="#b91c1c" />
            ) : (
              <Ionicons name="trash-outline" size={18} color="#b91c1c" />
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Legal;
