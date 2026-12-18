import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Body, BodySemibold, Caption, H1, H3 } from "@/src/components/Typography";
import { authClient } from "@/src/lib/auth";
import { useMealHistory } from "@/src/hooks/useMealHistory";
import type { MealHistoryItem } from "@/src/lib/meals-api";
import { isAuthExpired } from "@/src/lib/query-client";
import { healthScoreColor, scoreLabel, radius, spacing, useTheme } from "@/src/theme/index";

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function HistoryRow({ item, onPress }: { item: MealHistoryItem; onPress: () => void }) {
  const { colors, cardShadow } = useTheme();
  const [imgHidden, setImgHidden] = useState(false);
  const succeeded = item.status === "SUCCEEDED";
  const failed = item.status === "FAILED";
  const tint = succeeded && item.healthScore !== null
    ? healthScoreColor(item.healthScore, colors)
    : failed
      ? colors.danger
      : colors.warning;

  return (
    <TouchableOpacity
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }, cardShadow]}
      hitSlop={4}
      activeOpacity={0.8}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Open analysis from ${formatDate(item.createdAt)}`}
      accessibilityHint="Shows the full nutrition breakdown"
    >
      {item.imageUrl && !imgHidden ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={[styles.thumb, { backgroundColor: colors.border }]}
          contentFit="cover"
          onError={() => setImgHidden(true)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.thumb, styles.thumbFallback, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="nutrition-outline" size={24} color={colors.primaryDark} />
        </View>
      )}
      <View style={styles.rowText}>
        <BodySemibold color="textPrimary" numberOfLines={2}>
          {succeeded
            ? (item.summary ?? "Meal analysis")
            : failed
              ? (item.error ?? "Analysis failed")
              : "Analyzing your meal…"}
        </BodySemibold>
        <Caption dim style={{ marginTop: 4 }}>
          {new Date(item.createdAt).toLocaleTimeString(undefined, { timeStyle: "short" })}
          {succeeded && item.healthScore !== null ? ` · ${scoreLabel(item.healthScore)}` : ""}
        </Caption>
      </View>
      <View style={[styles.scoreChip, { backgroundColor: `${tint}1F` }]}>
        {succeeded && item.healthScore !== null ? (
          <BodySemibold style={{ color: tint }}>{item.healthScore}</BodySemibold>
        ) : (
          <Ionicons
            name={failed ? "alert-circle-outline" : "time-outline"}
            size={20}
            color={tint}
          />
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function HistoryScreen() {
  const { colors, cardShadow } = useTheme();
  const insets = useSafeAreaInsets();
  const history = useMealHistory();
  const items = history.data?.pages.flatMap((page) => page.items) ?? [];

  // Session expiry signs out (the auth gate redirects); other errors render
  // inline below. The sign-out callback is stable, so it stays formal in refs
  // rather than deep dep arrays.
  const signOutRef = useRef(() => authClient.signOut());
  signOutRef.current = () => authClient.signOut();
  useEffect(() => {
    if (history.error && isAuthExpired(history.error)) {
      void signOutRef.current();
    }
  }, [history.error]);

  // Refetch on every focus: cheap, keeps presigned thumbnails fresh, and
  // reflects deletions made on the detail screen. Methods are destructured
  // so callbacks below can depend on stable bindings instead of the
  // ever-changing query result object (which would refetch in a loop).
  const {
    refetch: refetchHistory,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching: isHistoryFetching,
  } = history;

  useFocusEffect(
    useCallback(() => {
      void refetchHistory();
    }, [refetchHistory]),
  );

  const onRefresh = useCallback(() => {
    void refetchHistory();
  }, [refetchHistory]);

  const onEndReached = useCallback(() => {
    if (!hasNextPage || isFetchingNextPage || isHistoryFetching) return;
    void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isHistoryFetching, fetchNextPage]);

  const openDetail = useCallback((id: string) => {
    router.push({ pathname: "/(app)/meal/[id]", params: { id } });
  }, []);

  const listError =
    history.error && !history.data
      ? history.error instanceof Error
        ? history.error.message
        : "Could not load history."
      : null;
  const appendError = history.error && history.data ? true : false;

  if (history.isPending) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Body dim style={{ marginTop: 12 }}>
            Loading your meals…
          </Body>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 120, flexGrow: items.length === 0 ? 1 : undefined },
        ]}
        showsVerticalScrollIndicator={false}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl refreshing={history.isRefetching} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <H1>Meal history</H1>
            {history.data?.pages[0] && (
              <Body>{history.data.pages[0].total} saved {history.data.pages[0].total === 1 ? "meal" : "meals"}</Body>
            )}
          </View>
        }
        ListEmptyComponent={
          listError ? (
            <View style={[styles.stateCard, { backgroundColor: colors.surface }, cardShadow]}>
              <Ionicons name="alert-circle-outline" size={32} color={colors.danger} />
              <H3 align="center" style={{ marginTop: 12 }}>
                Couldn&apos;t load history
              </H3>
              <Body align="center" dim style={{ marginTop: 6 }}>
                {listError}
              </Body>
              <TouchableOpacity
                style={[styles.retryButton, { backgroundColor: colors.primary }]}
                onPress={() => void history.refetch()}
                accessibilityRole="button"
                accessibilityLabel="Retry loading history"
                hitSlop={4}
              >
                <BodySemibold style={{ color: colors.textInverse }}>Try Again</BodySemibold>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.stateCard, { backgroundColor: colors.surface }, cardShadow]}>
              <Ionicons name="nutrition-outline" size={32} color={colors.primary} />
              <H3 align="center" style={{ marginTop: 12 }}>
                No meals yet
              </H3>
              <Body align="center" dim style={{ marginTop: 6 }}>
                Analyze your first meal from the Home tab and it will show up here.
              </Body>
            </View>
          )
        }
        ListFooterComponent={
          history.isFetchingNextPage ? (
            <ActivityIndicator
              size="small"
              color={colors.primary}
              style={{ marginVertical: 16 }}
            />
          ) : appendError ? (
            <TouchableOpacity
              style={styles.footerRetry}
              onPress={() => void history.fetchNextPage()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading more meals"
              hitSlop={4}
            >
              <BodySemibold style={{ color: colors.primary }}>
                Couldn&apos;t load more — tap to retry
              </BodySemibold>
            </TouchableOpacity>
          ) : null
        }
        renderItem={({ item, index }) => {
          const date = new Date(item.createdAt);
          const previous = items[index - 1];
          const startsDay = !previous || new Date(previous.createdAt).toDateString() !== date.toDateString();
          return (
            <View>
              {startsDay && (
                <BodySemibold style={{ marginBottom: spacing.sm, marginTop: spacing.sm }}>
                  {date.toLocaleDateString(undefined, { dateStyle: "full" })}
                </BodySemibold>
              )}
              <HistoryRow item={item} onPress={() => openDetail(item.id)} />
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 },
  header: { gap: spacing.xs, marginBottom: spacing.xl },
  stateCard: {
    borderRadius: radius.lg,
    padding: 28,
    marginTop: 24,
    alignItems: "center",
  },
  retryButton: {
    marginTop: 16,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.sm,
    marginBottom: 12,
  },
  thumb: { width: 76, height: 84, borderRadius: radius.md },
  thumbFallback: { alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, marginHorizontal: 12 },
  scoreChip: {
    minWidth: 40,
    padding: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  footerRetry: { alignItems: "center", paddingVertical: 16 },
});
