import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import * as Haptics from "expo-haptics";
import React from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, radius, spacing } from "@/src/theme/index";

const Layout = () => {
  const { colors, cardShadow } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          void Haptics.selectionAsync();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarActiveBackgroundColor: colors.primarySoft,
        tabBarLabelPosition: "below-icon",
        tabBarItemStyle: {
          borderRadius: radius.lg,
          overflow: "hidden",
        },
        tabBarStyle: {
          ...cardShadow,
          position: "absolute",
          bottom: insets.bottom + spacing.sm,
          marginHorizontal: spacing.lg,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderTopColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.xl,
          height: 72,
          padding: spacing.sm,
          paddingBottom: spacing.sm,
          paddingTop: spacing.sm,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.3,
          marginTop: -2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="scan-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="time-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
};

export default Layout;
