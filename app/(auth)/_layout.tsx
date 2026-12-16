import { Stack } from "expo-router";
import "react-native-reanimated";
import { useTheme } from "@/lib/ThemeContext";

const Layout = () => {
  const { isDark } = useTheme();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: isDark ? "#0B0D12" : "#FFFFFF" },
      }}
    >
      <Stack.Screen name="sign-up" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
    </Stack>
  );
};
export default Layout;
