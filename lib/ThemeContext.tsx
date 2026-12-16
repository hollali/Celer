import { createContext, useContext, useEffect, useState } from "react";
import { Platform, useColorScheme as useDeviceColorScheme } from "react-native";
import { useColorScheme as useNativewindColorScheme } from "nativewind";
import * as SecureStore from "expo-secure-store";

export type ThemeMode = "light" | "dark" | "system";
type Theme = "light" | "dark";

interface ThemeContextType {
  isDark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  resolvedTheme: Theme;
  isIOS: boolean;
  useLiquidGlass: boolean;
}

const THEME_STORAGE_KEY = "theme_mode";

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function readStoredTheme(): ThemeMode {
  try {
    const saved = SecureStore.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // SecureStore is unavailable on web / when the keychain is locked.
  }
  return "system";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { colorScheme, setColorScheme } = useNativewindColorScheme();
  const deviceScheme = useDeviceColorScheme();

  // Read synchronously so the first frame already uses the saved theme.
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readStoredTheme);

  // Apply the persisted mode once on mount. "system" follows the device.
  useEffect(() => {
    setColorScheme(themeMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    setColorScheme(mode);
    try {
      SecureStore.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Persisting is best-effort.
    }
  };

  // nativewind resolves "system" to light/dark, but stay defensive.
  const resolvedTheme: Theme =
    colorScheme === "dark" || colorScheme === "light" ? colorScheme : (deviceScheme ?? "light");

  const isIOS = Platform.OS === "ios";

  return (
    <ThemeContext.Provider
      value={{
        isDark: resolvedTheme === "dark",
        themeMode,
        setThemeMode,
        resolvedTheme,
        isIOS,
        useLiquidGlass: isIOS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      isDark: false,
      themeMode: "system" as ThemeMode,
      setThemeMode: () => {},
      resolvedTheme: "light" as Theme,
      isIOS: Platform.OS === "ios",
      useLiquidGlass: Platform.OS === "ios",
    };
  }
  return context;
}
