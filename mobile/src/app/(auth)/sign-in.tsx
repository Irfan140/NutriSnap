import { Wordmark } from "@/src/components/Wordmark";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  GoogleSignin,
  isErrorWithCode,
  isCancelledResponse,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import React, { useCallback, useState } from "react";
import { Image } from "expo-image";
import { Alert, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GoogleSignInButton from "@/src/components/GoogleSignInButton";
import { H1, Subtitle, BodySemibold, Caption } from "@/src/components/Typography";
import { authClient } from "@/src/lib/auth";
import { env } from "@/src/config/env";
import { SERVER_URL } from "@/src/lib/server-url";
import { useTheme, radius, spacing } from "@/src/theme/index";

/** Native Google SDK is configured once, up-front (id-token only flow). */
const WEB_CLIENT_ID = env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.split(".").reverse().join(".");
const needsIosClient = Platform.OS === "ios" && !iosClientId;
if (WEB_CLIENT_ID && !needsIosClient) {
  GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, iosClientId });
}

/** Maps a thrown native Google SDK error to user-facing copy. */
function googleFailureMessage(err: unknown): string {
  if (isErrorWithCode(err)) {
    if (err.code === statusCodes.IN_PROGRESS) {
      return "A Google sign-in is already in progress.";
    }
    if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return "Google Play Services is not available. Update it and try again.";
    }
    if (err.code === statusCodes.NULL_PRESENTER) {
      return "Google couldn’t open the account picker. Reopen NutriSnap and try again.";
    }
    // Only surface numeric SDK status codes. Native error messages may contain account details.
    if (Platform.OS === "android" && /^-?\d{1,6}$/.test(err.code)) {
      switch (err.code) {
        case "10":
          return "Google sign-in is misconfigured for this version of NutriSnap. Please contact support with code 10.";
        case "7":
          return "Google couldn’t connect. Check your internet connection and try again (code 7).";
        default:
          return `Google sign-in failed (code ${err.code}). Try again or share this code with support.`;
      }
    }
  }
  return "Could not sign in with Google. Please try again.";
}

export default function SignInScreen() {
  const { colors, cardShadow } = useTheme();
  const { refetch: refreshSession, error: sessionError } = authClient.useSession();
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleSignIn = useCallback(async () => {
    if (signingIn) return;
    void Haptics.selectionAsync();

    if (needsIosClient) {
      Alert.alert("Setup required", "Set EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME and rebuild the iOS app.");
      return;
    }
    if (!WEB_CLIENT_ID) {
      Alert.alert(
        "Setup required",
        "Google sign-in is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and rebuild the app.",
      );
      return;
    }
    if (!SERVER_URL) {
      Alert.alert(
        "Setup required",
        "Server URL is missing. Set EXPO_PUBLIC_SERVER_URL and restart Expo.",
      );
      return;
    }

    setSigningIn(true);
    let contactingServer = false;
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();

      // User closed the account chooser — keep the screen as-is.
      if (isCancelledResponse(response)) {
        return;
      }
      if (!isSuccessResponse(response)) {
        throw new Error("Unexpected Google sign-in response.");
      }
      const idToken = response.data.idToken;
      if (!idToken) {
        Alert.alert(
          "Sign In Failed",
          "Google did not return an ID token. Please try again.",
        );
        return;
      }

      contactingServer = true;
      const res = await authClient.signIn.social({
        provider: "google",
        idToken: { token: idToken },
      });
      if (res.error) {
        Alert.alert("Sign In Failed", res.error.message ?? "Could not sign in with Google");
        return;
      }
      // Refresh the session observed by the route guards after the cookie is stored.
      await refreshSession();
    } catch (err) {
      Alert.alert(
        "Sign In Failed",
        contactingServer
          ? "Could not connect to NutriSnap. Check your connection and try again."
          : googleFailureMessage(err),
      );
    } finally {
      setSigningIn(false);
    }
  }, [refreshSession, signingIn]);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Wordmark />

        <View style={[styles.hero, cardShadow]}>
          <Image
            source={require("../../../assets/images/salmon.jpg")}
            style={styles.photo}
            accessibilityLabel="Salmon with vegetables"
          />
          <View style={[styles.result, { backgroundColor: colors.surface }]}>
            <Ionicons name="scan-outline" size={24} color={colors.primaryDark} />
            <View style={styles.meal}>
              <Caption>Example analysis</Caption>
              <BodySemibold color="textPrimary">Salmon & veggies</BodySemibold>
            </View>
            <BodySemibold color="textPrimary">520 kcal</BodySemibold>
          </View>
        </View>

        <H1>Know your meal.{"\n"}<H1 color="primaryDark">One snap at a time.</H1></H1>
        <Subtitle style={styles.subtitle}>
          Get a calorie estimate, a macro breakdown and practical tips for your next meal.
        </Subtitle>
        {sessionError && (
          <Caption accessibilityRole="alert" align="center" style={[styles.warning, { color: colors.textPrimary }]}>
            Couldn’t check your session. Check your connection and try signing in again.
          </Caption>
        )}
        <GoogleSignInButton onPress={() => void handleGoogleSignIn()} loading={signingIn} />
        <Caption align="center" style={styles.note}>
          Sign in to save your meals and revisit past results.
        </Caption>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: 480,
    padding: spacing.xl,
  },
  hero: { marginTop: spacing.xl, marginBottom: spacing.xxl, borderRadius: radius.xl },
  photo: { width: "100%", aspectRatio: 1.13, borderRadius: radius.xl },
  result: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.md,
    marginHorizontal: spacing.md,
    marginTop: -spacing.xxxl,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  meal: { flexGrow: 1, flexShrink: 1 },
  subtitle: { marginTop: spacing.sm, marginBottom: spacing.xxl },
  warning: { marginBottom: spacing.md },
  note: { marginTop: spacing.lg },
});
