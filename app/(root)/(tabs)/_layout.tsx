import { icons } from "@/constants";
import { Tabs } from "expo-router";
import { BlurView } from "expo-blur";
import { Image, ImageSourcePropType, Platform, View } from "react-native";
import { useAuth } from "@clerk/clerk-expo";
import { useTheme } from "@/lib/ThemeContext";
import { useFetch } from "@/lib/fetch";
import { useTabStore } from "@/store";
import { Conversation } from "@/types/type";

const TabIcon = ({ source, focused }: { source: ImageSourcePropType; focused: boolean }) => (
  <View
    className={`h-12 w-12 items-center justify-center rounded-full ${
      focused ? "bg-general-400" : ""
    }`}
  >
    <Image
      source={source}
      tintColor={focused ? "#ffffff" : "#9ca3af"}
      resizeMode="contain"
      className="h-7 w-7"
    />
  </View>
);

export default function Layout() {
  const { isDark, useLiquidGlass } = useTheme();
  const tabBarVisible = useTabStore((s) => s.tabBarVisible);
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const { data: conversations } = useFetch<Conversation[]>(
    "/(api)/chat",
    getToken,
    isLoaded && Boolean(isSignedIn),
  );
  const unreadMessages = (conversations ?? []).reduce(
    (total, conversation) => total + (conversation.user_unread || 0),
    0,
  );

  const tabBarStyle: Record<string, unknown> = {
    backgroundColor: useLiquidGlass ? "transparent" : isDark ? "#101319" : "#333333",
    borderTopWidth: useLiquidGlass ? 0 : 1,
    borderTopColor: isDark ? "#272D37" : "transparent",
    borderRadius: 50,
    paddingBottom: 0,
    overflow: "hidden",
    marginHorizontal: 20,
    marginBottom: 20,
    height: 78,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexDirection: "row",
    position: "absolute",
    transform: [{ translateY: tabBarVisible ? 0 : 120 }],
    opacity: tabBarVisible ? 1 : 0,
  };

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "white",
        tabBarInactiveTintColor: "white",
        tabBarShowLabel: true,
        tabBarStyle,
        tabBarBackground: useLiquidGlass
          ? () => (
              <BlurView
                intensity={80}
                tint={isDark ? "systemMaterialDark" : "systemUltraThinMaterialLight"}
                style={{
                  flex: 1,
                  borderRadius: 50,
                  overflow: "hidden",
                }}
              />
            )
          : undefined,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon source={icons.home} focused={focused} />,
          tabBarAccessibilityLabel: "Home tab — shows your location and nearby drivers",
        }}
      />
      <Tabs.Screen
        name="rides"
        options={{
          title: "Rides",
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon source={icons.list} focused={focused} />,
          tabBarAccessibilityLabel: "Rides tab — view your ride history and payments",
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon source={icons.chat} focused={focused} />,
          tabBarBadge: unreadMessages > 0 ? unreadMessages : undefined,
          tabBarBadgeStyle: { backgroundColor: "#EF4444", color: "#FFFFFF" },
          tabBarAccessibilityLabel: "Chat tab — messages with drivers and support",
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerShown: false,
          tabBarIcon: ({ focused }) => <TabIcon source={icons.profile} focused={focused} />,
          tabBarAccessibilityLabel: "Profile tab — account settings and preferences",
        }}
      />
    </Tabs>
  );
}
