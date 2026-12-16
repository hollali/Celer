import { ClerkLoaded, ClerkProvider } from "@clerk/clerk-expo";
import { tokenCache } from "@clerk/clerk-expo/token-cache";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback } from "react";
import { View } from "react-native";
import "react-native-reanimated";
import "./global.css";
import { ThemeProvider, useTheme } from "@/lib/ThemeContext";
import { TokenSync } from "@/components/TokenSync";
import { NetworkStatus } from "@/components/NetworkStatus";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemedStatusBar } from "@/components/ThemedStatusBar";
import "@/lib/location-task";

// Prevent the splash screen from auto-hiding before asset loading is complete.
void SplashScreen.preventAutoHideAsync().catch((error) => {
  console.warn("Failed to prevent splash screen auto-hide:", error);
});

// Fade the splash out instead of cutting to a white frame.
SplashScreen.setOptions({ duration: 500, fade: true });

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
if (!publishableKey) {
  throw new Error(
    "Missing Publishable Key. Please set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in your .env file.",
  );
}

function AppStack() {
  const { isDark } = useTheme();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: isDark ? "#0B0D12" : "#FFFFFF" },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(root)" options={{ headerShown: false }} />
      <Stack.Screen name="(driver)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    "Jakarta-Bold": require("../assets/fonts/PlusJakartaSans-Bold.ttf"),
    "Jakarta-ExtraBold": require("../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
    "Jakarta-ExtraLight": require("../assets/fonts/PlusJakartaSans-ExtraLight.ttf"),
    "Jakarta-Light": require("../assets/fonts/PlusJakartaSans-Light.ttf"),
    "Jakarta-Medium": require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
    "Jakarta-Regular": require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
    "Jakarta-SemiBold": require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
  });

  // Hide only once the first screen has laid out, so there is no blank frame.
  // Hide on success or failure: a font error must never trap the app on the splash.
  const onLayoutRootView = useCallback(() => {
    if (loaded || fontError) {
      void SplashScreen.hideAsync().catch((error) => {
        console.warn("Failed to hide splash screen:", error);
      });
    }
  }, [loaded, fontError]);

  if (!loaded && !fontError) {
    return null;
  }

  return (
    <ClerkProvider tokenCache={tokenCache} publishableKey={publishableKey}>
      <ClerkLoaded>
        <View style={{ flex: 1 }} onLayout={onLayoutRootView}>
          <TokenSync />
          <NetworkStatus />
          <ThemeProvider>
            <ErrorBoundary>
              <ThemedStatusBar />
              <AppStack />
            </ErrorBoundary>
          </ThemeProvider>
        </View>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
