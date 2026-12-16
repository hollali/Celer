import { useOAuth, useAuth } from "@clerk/clerk-expo";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import CustomButton from "@/components/customButton";
import { icons } from "@/constants";
import { googleOAuth } from "@/lib/auth";
import { a11y } from "@/lib/accessibility";

const OAuth = () => {
  const { startOAuthFlow } = useOAuth({ strategy: "oauth_google" });
  const { getToken } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const result = await googleOAuth(startOAuthFlow, getToken);

      if (result.code === "session_exists") {
        Alert.alert("Success", "You're already signed in. Redirecting to home screen.");
        router.replace("/(root)/(tabs)/home");
        return;
      }

      Alert.alert(result.success ? "Success" : "Error", result.message);

      if (result.success) {
        router.replace("/(root)/(tabs)/home");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      <View
        className="mt-4 flex flex-row items-center justify-center gap-x-3"
        accessibilityLabel="or sign in with"
        accessibilityRole="none"
      >
        <View
          className="h-[1px] flex-1 bg-general-100 dark:bg-dark-border"
          accessibilityRole="none"
        />
        <Text className="text-lg dark:text-dark-text">Or</Text>
        <View
          className="h-[1px] flex-1 bg-general-100 dark:bg-dark-border"
          accessibilityRole="none"
        />
      </View>

      <CustomButton
        title="Log In with Google"
        className="mt-5 w-full shadow-none"
        IconLeft={() => (
          <Image
            source={icons.google}
            resizeMode="contain"
            className="mx-2 h-5 w-5"
            {...a11y("Google logo", "", "image")}
          />
        )}
        bgVariant="outline"
        textVariant="primary"
        onPress={handleGoogleSignIn}
        loading={loading}
      />
    </View>
  );
};

export default OAuth;
