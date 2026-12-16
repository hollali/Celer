import { useAuth, useUser } from "@clerk/clerk-expo";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { a11yButton, a11yHeader, a11ySwitch } from "@/lib/accessibility";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { normalizeGhanaPhone } from "@/lib/momo";
import { useTheme } from "@/lib/ThemeContext";
import { pickAndUploadImage } from "@/lib/upload";
import { UserProfile } from "@/types/type";

const VEHICLES = ["Economy", "Comfort", "SUV", "Bike"];

interface FormState {
  name: string;
  phone: string;
  bio: string;
  preferredVehicle: string;
  marketingOptIn: boolean;
  rideUpdates: boolean;
  avatarUrl: string;
}

const EditProfile = () => {
  const { user } = useUser();
  const { isDark } = useTheme();
  const { getToken, isLoaded } = useAuth();

  const {
    data: profile,
    loading: profileLoading,
    error: profileError,
    refetch,
  } = useFetch<UserProfile>("/(api)/user", getToken, isLoaded);

  const [form, setForm] = useState<FormState | null>(null);
  const [baseline, setBaseline] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Hydrate the form once the profile arrives (never set state during render).
  useEffect(() => {
    if (!profile || form) return;
    const next: FormState = {
      name: profile.name || user?.fullName || "",
      phone: profile.phone || "",
      bio: profile.bio || "",
      preferredVehicle: profile.preferred_vehicle || "Economy",
      marketingOptIn: profile.marketing_opt_in ?? false,
      rideUpdates: profile.ride_updates ?? true,
      avatarUrl: profile.avatar_url || "",
    };
    setForm(next);
    setBaseline(next);
  }, [profile, form, user?.fullName]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous));

  const email = profile?.email || user?.primaryEmailAddress?.emailAddress || "";

  const initials = useMemo(() => {
    const source = form?.name?.trim() || email;
    if (!source) return "U";
    return source
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }, [form?.name, email]);

  const completion = useMemo(() => {
    if (!form) return 0;
    const filled = [
      form.name.trim(),
      email,
      form.phone.trim(),
      form.bio.trim(),
      form.avatarUrl,
    ].filter(Boolean).length;
    return Math.round((filled / 5) * 100);
  }, [form, email]);

  const hasChanges = useMemo(
    () => Boolean(form && baseline && JSON.stringify(form) !== JSON.stringify(baseline)),
    [form, baseline],
  );

  const handleBack = useCallback(() => {
    if (!hasChanges) {
      router.back();
      return;
    }
    Alert.alert("Discard changes?", "You have unsaved profile changes.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => router.back() },
    ]);
  }, [hasChanges]);

  const resetChanges = () => {
    if (baseline) setForm(baseline);
  };

  const uploadAvatar = async (source: "library" | "camera") => {
    if (uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const result = await pickAndUploadImage("profile_photo", source);
      if (result) update("avatarUrl", result.url);
    } catch (e) {
      Alert.alert("Upload failed", (e as Error).message || "Could not upload the photo.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const changeAvatar = () => {
    Alert.alert("Profile photo", "Choose a source", [
      { text: "Camera", onPress: () => uploadAvatar("camera") },
      { text: "Photo library", onPress: () => uploadAvatar("library") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleSave = async () => {
    if (!form || saving || !hasChanges) return;

    if (!form.name.trim()) {
      Alert.alert("Name required", "Please enter your name.");
      return;
    }

    let phone = form.phone.trim();
    if (phone) {
      const normalized = normalizeGhanaPhone(phone);
      if (!normalized) {
        Alert.alert("Invalid phone number", "Enter a Ghanaian number like 024 123 4567.");
        return;
      }
      phone = normalized;
    }

    setSaving(true);
    try {
      const token = await getToken();
      const response = await fetchAPI(
        "/(api)/user",
        {
          method: "PATCH",
          body: JSON.stringify({
            name: form.name.trim(),
            phone,
            bio: form.bio.trim(),
            preferred_vehicle: form.preferredVehicle,
            marketing_opt_in: form.marketingOptIn,
            ride_updates: form.rideUpdates,
            avatar_url: form.avatarUrl || undefined,
          }),
        },
        token,
      );

      const saved = response?.data;
      const next: FormState = saved
        ? {
            name: saved.name ?? form.name,
            phone: saved.phone ?? phone,
            bio: saved.bio ?? form.bio,
            preferredVehicle: saved.preferred_vehicle ?? form.preferredVehicle,
            marketingOptIn: saved.marketing_opt_in ?? form.marketingOptIn,
            rideUpdates: saved.ride_updates ?? form.rideUpdates,
            avatarUrl: saved.avatar_url ?? form.avatarUrl,
          }
        : { ...form, phone };
      setForm(next);
      setBaseline(next);

      Alert.alert("Profile updated", "Your changes have been saved.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert("Could not save", (e as Error).message || "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View className="flex-row items-center justify-between border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
      <TouchableOpacity onPress={handleBack} {...a11yButton("Go back", "Return to profile")}>
        <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
      </TouchableOpacity>
      <Text
        className="font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
        {...a11yHeader("Edit Profile")}
      >
        Edit Profile
      </Text>
      <TouchableOpacity
        onPress={resetChanges}
        disabled={!hasChanges}
        {...a11yButton("Reset changes", undefined, !hasChanges)}
      >
        <Text
          className={`font-JakartaMedium ${
            hasChanges ? "text-primary-500" : "text-slate-300 dark:text-dark-text-tertiary"
          }`}
        >
          Reset
        </Text>
      </TouchableOpacity>
    </View>
  );

  if (profileError) {
    return (
      <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
        {header}
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons name="cloud-offline-outline" size={48} color="#94a3b8" />
          <Text className="mt-3 text-center font-JakartaMedium text-base text-slate-600 dark:text-dark-text-secondary">
            {profileError}
          </Text>
          <TouchableOpacity
            onPress={refetch}
            className="mt-4 rounded-full bg-primary-500 px-6 py-2.5"
            {...a11yButton("Retry", "Try loading your profile again")}
          >
            <Text className="font-JakartaBold text-sm text-white">Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if ((profileLoading && !profile) || !form) {
    return (
      <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
        {header}
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0286FF" />
          <Text className="mt-3 font-JakartaMedium text-sm text-slate-500 dark:text-dark-text-secondary">
            Loading your profile...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const avatarUri = form.avatarUrl || user?.imageUrl || "";

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      {header}

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          className="px-5"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          {/* Avatar + completion */}
          <View className="mt-5 items-center rounded-2xl border border-slate-100 bg-white p-5 dark:border-dark-border dark:bg-dark-card">
            <View className="relative">
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} className="h-24 w-24 rounded-full" />
              ) : (
                <View className="h-24 w-24 items-center justify-center rounded-full bg-primary-100 dark:bg-primary-900/30">
                  <Text className="font-JakartaBold text-3xl text-primary-600 dark:text-primary-300">
                    {initials}
                  </Text>
                </View>
              )}
              <TouchableOpacity
                onPress={changeAvatar}
                disabled={uploadingAvatar}
                className="absolute -bottom-1 -right-1 h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-primary-500 dark:border-dark-card"
                {...a11yButton("Change profile photo", undefined, uploadingAvatar)}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="camera" size={16} color="white" />
                )}
              </TouchableOpacity>
            </View>

            <Text className="mt-3 font-JakartaBold text-base text-slate-900 dark:text-dark-text">
              {form.name || "Your profile"}
            </Text>
            <Text className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
              Profile completion: {completion}%
            </Text>
            <View className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-dark-border">
              <View style={{ width: `${completion}%` }} className="h-2 bg-emerald-500" />
            </View>
            <TouchableOpacity
              onPress={changeAvatar}
              disabled={uploadingAvatar}
              {...a11yButton("Change photo", undefined, uploadingAvatar)}
            >
              <Text className="mt-3 font-JakartaSemiBold text-sm text-primary-500">
                Change photo
              </Text>
            </TouchableOpacity>
          </View>

          {/* Personal info */}
          <Text className="mb-2 mt-5 font-JakartaMedium text-xs uppercase tracking-widest text-slate-400 dark:text-dark-text-secondary">
            Personal info
          </Text>
          <View className="rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="mb-1 text-slate-500 dark:text-dark-text-secondary">Full Name</Text>
            <TextInput
              value={form.name}
              onChangeText={(value) => update("name", value)}
              maxLength={100}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-black dark:border-dark-border dark:bg-dark-bg dark:text-dark-text"
              placeholder="Your full name"
              placeholderTextColor="#8E8E93"
              accessibilityLabel="Full name"
            />

            <Text className="mb-1 mt-4 text-slate-500 dark:text-dark-text-secondary">Email</Text>
            <View className="flex-row items-center rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 dark:border-dark-border dark:bg-dark-border/40">
              <Text
                className="flex-1 text-slate-500 dark:text-dark-text-secondary"
                numberOfLines={1}
              >
                {email || "No email"}
              </Text>
              <Ionicons name="lock-closed-outline" size={14} color="#94a3b8" />
            </View>
            <Text className="mt-1 text-[11px] text-slate-400 dark:text-dark-text-tertiary">
              Managed by your Celer login. Contact support to change it.
            </Text>

            <Text className="mb-1 mt-4 text-slate-500 dark:text-dark-text-secondary">
              Phone Number
            </Text>
            <TextInput
              value={form.phone}
              onChangeText={(value) => update("phone", value)}
              keyboardType="phone-pad"
              maxLength={20}
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-black dark:border-dark-border dark:bg-dark-bg dark:text-dark-text"
              placeholder="+233 24 123 4567"
              placeholderTextColor="#8E8E93"
              accessibilityLabel="Phone number"
            />

            <View className="mt-4 flex-row items-center justify-between">
              <Text className="text-slate-500 dark:text-dark-text-secondary">Rider Bio</Text>
              <Text className="text-[11px] text-slate-400 dark:text-dark-text-tertiary">
                {form.bio.length}/500
              </Text>
            </View>
            <TextInput
              value={form.bio}
              onChangeText={(value) => update("bio", value)}
              multiline
              maxLength={500}
              textAlignVertical="top"
              className="mt-1 min-h-20 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-black dark:border-dark-border dark:bg-dark-bg dark:text-dark-text"
              placeholder="Tell drivers useful preferences"
              placeholderTextColor="#8E8E93"
              accessibilityLabel="Rider bio"
            />
          </View>

          {/* Preferences */}
          <Text className="mb-2 mt-5 font-JakartaMedium text-xs uppercase tracking-widest text-slate-400 dark:text-dark-text-secondary">
            Preferences
          </Text>
          <View className="rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
            <Text className="mb-3 font-JakartaMedium text-slate-800 dark:text-dark-text">
              Preferred Ride Type
            </Text>
            <View
              className="flex-row flex-wrap gap-2"
              accessibilityLabel="Preferred ride type"
              accessibilityRole="none"
            >
              {VEHICLES.map((vehicle) => {
                const selected = form.preferredVehicle === vehicle;
                return (
                  <TouchableOpacity
                    key={vehicle}
                    onPress={() => update("preferredVehicle", vehicle)}
                    className={`rounded-full border px-4 py-2 ${
                      selected
                        ? "border-primary-500 bg-primary-500"
                        : "border-slate-200 bg-white dark:border-dark-border dark:bg-dark-bg"
                    }`}
                    {...a11yButton(
                      vehicle,
                      `Select ${vehicle} as preferred ride type`,
                      false,
                      selected,
                    )}
                  >
                    <Text
                      className={`font-JakartaMedium ${
                        selected ? "text-white" : "text-slate-700 dark:text-dark-text-secondary"
                      }`}
                    >
                      {vehicle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Notifications */}
          <Text className="mb-2 mt-5 font-JakartaMedium text-xs uppercase tracking-widest text-slate-400 dark:text-dark-text-secondary">
            Notifications
          </Text>
          <View className="overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-dark-border dark:bg-dark-card">
            <View className="flex-row items-center justify-between px-4 py-4">
              <View className="flex-1 pr-3">
                <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                  Ride updates
                </Text>
                <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">
                  Get pickup, drop-off and delay notifications.
                </Text>
              </View>
              <Switch
                value={form.rideUpdates}
                onValueChange={(value) => update("rideUpdates", value)}
                {...a11ySwitch("Ride updates notifications", form.rideUpdates)}
              />
            </View>
            <View className="h-px bg-slate-100 dark:bg-dark-border" />
            <View className="flex-row items-center justify-between px-4 py-4">
              <View className="flex-1 pr-3">
                <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
                  Promotional messages
                </Text>
                <Text className="text-xs text-slate-500 dark:text-dark-text-secondary">
                  Receive offers and discount alerts.
                </Text>
              </View>
              <Switch
                value={form.marketingOptIn}
                onValueChange={(value) => update("marketingOptIn", value)}
                {...a11ySwitch("Promotional messages", form.marketingOptIn)}
              />
            </View>
          </View>
        </ScrollView>

        {/* Sticky save bar */}
        <View className="border-t border-slate-100 bg-white px-5 py-3 dark:border-dark-border dark:bg-dark-card">
          <TouchableOpacity
            onPress={handleSave}
            disabled={!hasChanges || saving}
            className={`items-center rounded-full py-3.5 ${
              hasChanges && !saving ? "bg-primary-500" : "bg-slate-300 dark:bg-dark-border"
            }`}
            {...a11yButton(
              "Save Changes",
              hasChanges ? "Save your profile updates" : "No changes to save",
              !hasChanges || saving,
            )}
          >
            {saving ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="font-JakartaBold text-white">
                {hasChanges ? "Save Changes" : "No Changes"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default EditProfile;
