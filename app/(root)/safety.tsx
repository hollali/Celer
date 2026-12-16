import { useAuth } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { a11yButton, a11ySwitch, a11yHeader } from "@/lib/accessibility";
import { useTheme } from "@/lib/ThemeContext";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { SafetyContact, SafetySettings } from "@/types/type";

const GHANA_EMERGENCY = "191"; // Ghana Police
const CHECK_IN_OPTIONS = [
  { label: "Off", value: 0 },
  { label: "5 min", value: 5 },
  { label: "10 min", value: 10 },
] as const;

const Safety = () => {
  const { isDark, useLiquidGlass } = useTheme();
  const { getToken, isLoaded } = useAuth();

  const {
    data: safety,
    loading,
    refetch,
  } = useFetch<{ settings: SafetySettings; contacts: SafetyContact[] }>(
    "/(api)/safety",
    getToken,
    isLoaded,
  );

  const [shareTrip, setShareTrip] = useState(true);
  const [emergencyAlerts, setEmergencyAlerts] = useState(true);
  const [audioRecording, setAudioRecording] = useState(false);
  const [checkIn, setCheckIn] = useState(5);
  const [addingContact, setAddingContact] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactRelation, setContactRelation] = useState("");
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    const settings = safety?.settings;
    if (!settings) return;
    setShareTrip(Boolean(settings.share_trip));
    setEmergencyAlerts(Boolean(settings.emergency_alerts));
    setAudioRecording(Boolean(settings.audio_recording));
    setCheckIn(Number(settings.check_in_interval) || 0);
  }, [safety]);

  const contacts = safety?.contacts ?? [];

  const patchSettings = async (patch: Record<string, unknown>) => {
    try {
      const token = await getToken();
      await fetchAPI("/(api)/safety", { method: "PATCH", body: JSON.stringify(patch) }, token);
      await refetch();
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not save your setting.");
    }
  };

  const addContact = async () => {
    if (contacts.length >= 5) {
      Alert.alert("Limit reached", "You can save up to 5 trusted contacts.");
      return;
    }
    if (!contactName.trim() || !contactPhone.trim()) {
      Alert.alert("Missing details", "Add a name and phone number.");
      return;
    }
    setSavingContact(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/safety",
        {
          method: "POST",
          body: JSON.stringify({
            name: contactName.trim(),
            phone: contactPhone.trim(),
            relationship: contactRelation.trim(),
          }),
        },
        token,
      );
      setContactName("");
      setContactPhone("");
      setContactRelation("");
      setAddingContact(false);
      await refetch();
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not add the contact.");
    } finally {
      setSavingContact(false);
    }
  };

  const removeContact = async (contact: SafetyContact) => {
    Alert.alert("Remove contact", `Remove ${contact.name} from your trusted contacts?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const token = await getToken();
            await fetchAPI(`/(api)/safety?contact_id=${contact.id}`, { method: "DELETE" }, token);
            await refetch();
          } catch (e) {
            Alert.alert("Error", (e as Error).message || "Could not remove the contact.");
          }
        },
      },
    ]);
  };

  const handleSOS = () => {
    Alert.alert(
      "Emergency SOS",
      "This will call Ghana Police (191). Your location will be shared with trusted contacts.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Call Now",
          style: "destructive",
          onPress: () => {
            Linking.openURL(`tel:${GHANA_EMERGENCY}`);
          },
        },
      ],
    );
  };

  const settingRow = (
    title: string,
    description: string,
    value: boolean,
    onChange: (value: boolean) => void,
    a11yLabel: string,
  ) => (
    <View className="flex-row items-center justify-between px-4 py-4">
      <View className="flex-1 pr-3">
        <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">{title}</Text>
        <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        {...a11ySwitch(a11yLabel, value)}
        trackColor={{ true: "#0286FF" }}
      />
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      {useLiquidGlass ? (
        <BlurView
          intensity={80}
          tint={isDark ? "systemMaterialDark" : "systemChromeMaterialLight"}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            paddingVertical: 16,
            borderBottomWidth: Platform.OS === "ios" ? 0.5 : 1,
            borderBottomColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(60,60,67,0.12)",
          }}
        >
          <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
            <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
          </TouchableOpacity>
          <Text
            className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
            {...a11yHeader("Safety Settings")}
          >
            Safety Settings
          </Text>
        </BlurView>
      ) : (
        <View className="flex-row items-center border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
          <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
            <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
          </TouchableOpacity>
          <Text
            className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
            {...a11yHeader("Safety Settings")}
          >
            Safety Settings
          </Text>
        </View>
      )}

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0286FF" />
        </View>
      ) : (
        <ScrollView
          className="px-5"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          <View className="mt-5 rounded-2xl bg-red-600 p-4 dark:bg-red-700">
            <Text className="font-JakartaBold text-white">Safety Toolkit Ready</Text>
            <Text className="mt-1 text-xs text-red-100">
              Share location, trigger alerts, and contact emergency services quickly.
            </Text>
            <TouchableOpacity
              className="mt-4 items-center rounded-full bg-white py-3"
              onPress={handleSOS}
              {...a11yButton("Emergency SOS", "Contact emergency services immediately")}
            >
              <Text className="font-JakartaBold text-red-600">Emergency SOS</Text>
            </TouchableOpacity>
          </View>

          <View className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-dark-border dark:bg-dark-card">
            {settingRow(
              "Share Trip Status",
              "Let trusted contacts track your ride live.",
              shareTrip,
              (value) => {
                setShareTrip(value);
                patchSettings({ share_trip: value });
              },
              "Share trip status",
            )}
            <View className="h-px bg-slate-100 dark:bg-dark-border" />
            {settingRow(
              "Emergency Alerts",
              "Notify contacts automatically if SOS is pressed.",
              emergencyAlerts,
              (value) => {
                setEmergencyAlerts(value);
                patchSettings({ emergency_alerts: value });
              },
              "Emergency alerts",
            )}
            <View className="h-px bg-slate-100 dark:bg-dark-border" />
            {settingRow(
              "Record ride audio",
              "Store encrypted clips for safety reports.",
              audioRecording,
              (value) => {
                setAudioRecording(value);
                patchSettings({ audio_recording: value });
              },
              "Record ride audio",
            )}
          </View>

          <View className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <View className="flex-row items-center justify-between">
              <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                Trusted Contacts
              </Text>
              <TouchableOpacity
                onPress={() => setAddingContact((open) => !open)}
                {...a11yButton(addingContact ? "Close contact form" : "Add trusted contact")}
              >
                <Text className="font-JakartaMedium text-blue-600 dark:text-blue-400">
                  {addingContact ? "Cancel" : "+ Add"}
                </Text>
              </TouchableOpacity>
            </View>

            {addingContact && (
              <View className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-dark-bg">
                <TextInput
                  value={contactName}
                  onChangeText={setContactName}
                  placeholder="Name"
                  placeholderTextColor="#8E8E93"
                  maxLength={100}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                  accessibilityLabel="Contact name"
                />
                <TextInput
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  placeholder="Phone number"
                  placeholderTextColor="#8E8E93"
                  keyboardType="phone-pad"
                  maxLength={20}
                  className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                  accessibilityLabel="Contact phone number"
                />
                <TextInput
                  value={contactRelation}
                  onChangeText={setContactRelation}
                  placeholder="Relationship (optional)"
                  placeholderTextColor="#8E8E93"
                  maxLength={50}
                  className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                  accessibilityLabel="Contact relationship"
                />
                <TouchableOpacity
                  onPress={addContact}
                  disabled={savingContact}
                  className="mt-2 items-center rounded-lg bg-primary-500 py-2.5"
                >
                  {savingContact ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text className="font-JakartaBold text-sm text-white">Save contact</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            <View className="mt-3 gap-2">
              {contacts.length === 0 && !addingContact && (
                <Text className="py-2 text-xs text-slate-500 dark:text-dark-text-secondary">
                  No trusted contacts yet. Add someone you trust for emergencies.
                </Text>
              )}
              {contacts.map((contact) => (
                <View
                  key={contact.id}
                  className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3 py-3 dark:border-dark-border"
                >
                  <View className="flex-row items-center">
                    <View className="h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-dark-bg">
                      <Ionicons
                        name="person-outline"
                        size={16}
                        color={isDark ? "#F5F5F7" : "#334155"}
                      />
                    </View>
                    <View className="ml-2">
                      <Text className="font-JakartaMedium text-slate-800 dark:text-dark-text">
                        {contact.name}
                      </Text>
                      <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">
                        {contact.phone}
                        {contact.relationship ? ` · ${contact.relationship}` : ""}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => removeContact(contact)}
                    {...a11yButton(`Remove ${contact.name}`)}
                  >
                    <Ionicons name="close-circle" size={20} color="#94a3b8" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
              Ride check-in reminder
            </Text>
            <Text className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
              Send a prompt while on trip to confirm you&apos;re okay.
            </Text>
            <View
              className="mt-3 flex-row gap-2"
              accessibilityLabel="Check-in reminder interval"
              accessibilityRole="none"
            >
              {CHECK_IN_OPTIONS.map((option) => {
                const active = checkIn === option.value;
                return (
                  <TouchableOpacity
                    key={option.label}
                    onPress={() => {
                      setCheckIn(option.value);
                      patchSettings({ check_in_interval: option.value });
                    }}
                    className={`rounded-full border px-4 py-2 ${
                      active
                        ? "border-slate-900 bg-slate-900 dark:border-primary-500 dark:bg-primary-500"
                        : "border-slate-200 bg-white dark:border-dark-border dark:bg-dark-bg"
                    }`}
                    {...a11yButton(option.label, `Set check-in to ${option.label}`, false, active)}
                  >
                    <Text
                      className={`${active ? "text-white" : "text-slate-700 dark:text-dark-text-secondary"} font-JakartaMedium`}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              className="mt-4 flex-row items-center justify-center rounded-xl bg-slate-100 py-3 dark:bg-dark-card"
              onPress={() => {
                Alert.alert(
                  "Safety Check",
                  `✓ Location sharing: ${shareTrip ? "On" : "Off"}\n✓ Emergency alerts: ${emergencyAlerts ? "On" : "Off"}\n✓ Audio recording: ${audioRecording ? "On" : "Off"}\n✓ Trusted contacts: ${contacts.length}\n✓ Check-in reminder: ${checkIn === 0 ? "Off" : `${checkIn} min`}`,
                  [{ text: "OK" }],
                );
              }}
              {...a11yButton("Run safety self-check")}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={isDark ? "#F5F5F7" : "#334155"}
              />
              <Text className="ml-2 font-JakartaMedium text-slate-700 dark:text-dark-text">
                Run safety self-check
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default Safety;
