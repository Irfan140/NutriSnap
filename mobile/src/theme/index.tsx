import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { useColorScheme } from "react-native";
import * as SystemUI from "expo-system-ui";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";

const THEME_KEY = "nutrisnap_theme_mode";
type ThemeMode = "system" | "light" | "dark";

// ================================================================
// Color tokens
// ================================================================

export const lightColors = {
  onPhoto: "#FFFFFF" as string,
  primary: "#197051" as string,
  action: "#103F32" as string,
  primaryDark: "#156247" as string,
  primarySoft: "#DDF2CE" as string,
  primaryMuted: "#E6F3DE" as string,
  accent: "#7955A8" as string,
  accentSoft: "#F1EAFB" as string,
  background: "#F6F7F0" as string,
  surface: "#FFFFFF" as string,
  surfaceAlt: "#EBEEE5" as string,
  textPrimary: "#142E25" as string,
  textSecondary: "#42594E" as string,
  textMuted: "#607369" as string,
  textInverse: "#FFFFFF" as string,
  border: "#DCE4D9" as string,
  borderLight: "#EBEEE5" as string,
  inputBg: "#EBEEE5" as string,
  danger: "#C64439" as string,
  dangerDark: "#DC2626" as string,
  dangerSoft: "#FEF2F2" as string,
  success: "#197051" as string,
  warning: "#A65C10" as string,
};

export type AppColors = typeof lightColors;

export const darkColors: AppColors = {
  onPhoto: "#FFFFFF",
  primary: "#C3F86B",
  action: "#C3F86B",
  primaryDark: "#80E4AF",
  primarySoft: "#294632",
  primaryMuted: "#223B2E",
  accent: "#CEB3FA",
  accentSoft: "#382C46",
  background: "#101B16",
  surface: "#1B2A23",
  surfaceAlt: "#24372C",
  textPrimary: "#F5F9EC",
  textSecondary: "#C2D1C5",
  textMuted: "#9BB1A2",
  textInverse: "#142E25",
  border: "#354A3D",
  borderLight: "#1B2A23",
  inputBg: "#1B2A23",
  danger: "#F87171",
  dangerDark: "#C64439",
  dangerSoft: "#1C1216",
  success: "#C3F86B",
  warning: "#FBBF24",
};

// ================================================================
// Typography scale
// ================================================================

export const typography = {
  heading1: { fontSize: 34, fontWeight: "800" as const, lineHeight: 41, letterSpacing: -1.2 },
  heading2: { fontSize: 24, fontWeight: "800" as const, lineHeight: 30, letterSpacing: -0.3 },
  heading3: { fontSize: 19, fontWeight: "700" as const, lineHeight: 24, letterSpacing: -0.2 },
  subtitle: { fontSize: 15, fontWeight: "500" as const, lineHeight: 21, letterSpacing: 0 },
  body: { fontSize: 15, fontWeight: "400" as const, lineHeight: 22, letterSpacing: 0 },
  bodySemibold: { fontSize: 15, fontWeight: "600" as const, lineHeight: 22, letterSpacing: 0 },
  bodySmall: { fontSize: 13, fontWeight: "400" as const, lineHeight: 18, letterSpacing: 0 },
  caption: { fontSize: 12, fontWeight: "500" as const, lineHeight: 16, letterSpacing: 0.2 },
  captionBold: { fontSize: 12, fontWeight: "700" as const, lineHeight: 16, letterSpacing: 0.2 },
  button: { fontSize: 16, fontWeight: "700" as const, lineHeight: 20, letterSpacing: 0.3 },
  brand: { fontSize: 22, fontWeight: "800" as const, lineHeight: 28, letterSpacing: -0.8 },
  score: { fontSize: 30, fontWeight: "800" as const, lineHeight: 41, letterSpacing: -1.2 },
} as const;

export type TypographyPreset = keyof typeof typography;

// ================================================================
// Radius and Spacing
// ================================================================

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, full: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

// ================================================================
// Shadows
// ================================================================

export const cardShadowLight = {
  shadowColor: "#142E25", shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06, shadowRadius: 12, elevation: 2,
} as const;

export const cardShadowDark = {
  shadowColor: "#000000", shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.3, shadowRadius: 16, elevation: 4,
} as const;

export const buttonShadowLight = {
  shadowColor: "#156247", shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.14, shadowRadius: 16, elevation: 4,
} as const;

export const buttonShadowDark = {
  shadowColor: "#80E4AF", shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08, shadowRadius: 14, elevation: 5,
} as const;

// ================================================================
// Theme object
// ================================================================

export interface Theme {
  colors: AppColors;
  isDark: boolean;
  cardShadow: Record<string, unknown>;
  buttonShadow: Record<string, unknown>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

function createBaseTheme(isDark: boolean): Omit<Theme, "themeMode" | "setThemeMode"> {
  return {
    colors: isDark ? darkColors : lightColors,
    isDark,
    cardShadow: (isDark ? cardShadowDark : cardShadowLight) as Record<string, unknown>,
    buttonShadow: (isDark ? buttonShadowDark : buttonShadowLight) as Record<string, unknown>,
  };
}

// ================================================================
// Context and Provider
// ================================================================

const ThemeContext = createContext<Theme>({
  ...createBaseTheme(false),
  themeMode: "system" as ThemeMode,
  setThemeMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");

  // Load saved preference
  useEffect(() => {
    SecureStore.getItemAsync(THEME_KEY).then((saved) => {
      if (saved === "light" || saved === "dark" || saved === "system") {
        setThemeModeState(saved);
      }
    });
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    SecureStore.setItemAsync(THEME_KEY, mode);
  }, []);

  const isDark =
    themeMode === "system" ? systemScheme === "dark" : themeMode === "dark";

  const base = useMemo(() => createBaseTheme(isDark), [isDark]);

  const theme = useMemo<Theme>(
    () => ({ ...base, themeMode, setThemeMode }),
    [base, themeMode, setThemeMode],
  );

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background);
  }, [theme.colors.background]);

  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

// ================================================================
// Utility: health score helpers
// ================================================================

export function healthScoreColor(score: number, colors: AppColors): string {
  if (score >= 75) return colors.success;
  if (score >= 50) return colors.warning;
  return colors.danger;
}

export function scoreLabel(score: number): string {
  if (score >= 75) return "Great choice";
  if (score >= 50) return "Decent choice";
  return "Handle with care";
}