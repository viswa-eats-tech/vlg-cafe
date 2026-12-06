import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { apiGet } from "@/src/api";
import { fmtPrice } from "@/src/utils/format";
import type { MenuItem } from "@/src/types";
import { useStore } from "@/src/store";
import { useToast } from "@/src/components/Toast";
import {
  Chip,
  EmptyState,
  CafeLoader,
  LoadingDots,
  PixelButton,
  PixelCard,
  SearchBar,
  SectionHeader,
} from "@/src/components/ui";
import { MenuItemCard } from "@/src/components/MenuItemCard";
import { ItemSheet } from "@/src/components/ItemSheet";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import { usesNativeTabs } from "@/src/navigation";

export default function MenuScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { count, total, addItem } = useStore();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("ALL");
  const [visibleCount, setVisibleCount] = useState(8);
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const loadingMore = useRef(false);

  const {
    data: items,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["menu"],
    queryFn: () => apiGet<MenuItem[]>("/menu"),
  });

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set((items ?? []).map((i) => i.category)))],
    [items],
  );

  const filtered = useMemo(() => {
    let list = items ?? [];
    if (cat !== "ALL") list = list.filter((i) => i.category === cat);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((i) => `${i.name} ${i.description} ${i.category}`.toLowerCase().includes(q));
    return list;
  }, [items, cat, query]);

  useEffect(() => {
    setVisibleCount(8);
    loadingMore.current = false;
  }, [query, cat]);

  const data = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;

  const loadMore = () => {
    if (!hasMore || loadingMore.current) return;
    loadingMore.current = true;
    setTimeout(() => {
      loadingMore.current = false;
      setVisibleCount((c) => c + 6);
    }, 450);
  };

  const quickAdd = (item: MenuItem) => {
    addItem(item, 1, {});
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    toast.show(`${item.name} added to cart`, "success");
  };

  const renderItem = ({ item, index }: { item: MenuItem; index: number }) => {
    const prev = index > 0 ? data[index - 1] : null;
    const showHeader = !prev || prev.category !== item.category;
    return (
      <Animated.View layout={LinearTransition.springify().damping(18)}>
        {showHeader ? (
          <Animated.View entering={FadeInDown.duration(350)}>
            <SectionHeader title={item.category} />
          </Animated.View>
        ) : null}
        <MenuItemCard
          item={item}
          index={index}
          onPress={() => setSheetItem(item)}
          onQuickAdd={() => quickAdd(item)}
        />
      </Animated.View>
    );
  };

  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  return (
    <View style={styles.root}>
      <Animated.View entering={FadeInDown.duration(500).springify()} style={[styles.header, { paddingTop: insets.top }]}>
        <Animated.Text entering={FadeInDown.delay(100).duration(400)} style={styles.logo}>
          VLG CAFE
        </Animated.Text>
        <Animated.View entering={FadeInDown.delay(180).duration(400)} style={styles.searchWrap}>
          <SearchBar value={query} onChangeText={setQuery} />
        </Animated.View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {categories.map((c, index) => (
            <Animated.View key={c} entering={FadeInDown.delay(index * 45).duration(320)}>
              <Chip
                label={c.toUpperCase()}
                selected={cat === c}
                onPress={() => setCat(c)}
                testID={`category-chip-${c.toLowerCase().replace(/\s+/g, "-")}`}
              />
            </Animated.View>
          ))}
        </ScrollView>
      </Animated.View>

      <FlatList
        data={data}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={[styles.list, { paddingBottom: count > 0 ? 130 : 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        ListEmptyComponent={
          isLoading ? (
            <CafeLoader />
          ) : isError ? (
            <EmptyState
              icon="cloud-offline"
              title="MENU FAILED TO LOAD"
              message="Tap retry to fire up the kitchen again."
              action={
                <PixelButton
                  label="RETRY"
                  icon="refresh"
                  onPress={() => refetch()}
                  testID="menu-retry-button"
                  style={styles.emptyAction}
                />
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title="NOTHING FOUND"
              message="No items match your search. Try another craving."
            />
          )
        }
        ListFooterComponent={hasMore ? <LoadingDots label="LOADING MORE" /> : undefined}
      />

      {count > 0 ? (
        <Animated.View
          entering={FadeInDown.duration(250)}
          style={[styles.cartBarOuter, { bottom: bottomChrome + 16 }]}
        >
          <PixelCard>
            <Pressable testID="floating-cart-bar" onPress={() => router.push("/cart")} style={styles.cartBar}>
              <View style={styles.cartCount}>
                <Text style={styles.cartCountText}>{count}</Text>
              </View>
              <Text style={styles.cartBarLabel}>VIEW CART</Text>
              <Text style={styles.cartBarTotal}>{fmtPrice(total)}</Text>
            </Pressable>
          </PixelCard>
        </Animated.View>
      ) : null}

      <ItemSheet item={sheetItem} onClose={() => setSheetItem(null)} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { backgroundColor: colors.surface },
  logo: {
    fontFamily: fonts.pixel,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.onSurface,
    marginTop: 18,
    marginHorizontal: 16,
  },
  searchWrap: { marginTop: 14, paddingHorizontal: 16 },
  chipRow: { paddingHorizontal: 16, gap: 8, paddingVertical: 12, flexShrink: 0 },
  list: { paddingHorizontal: 16 },
  emptyAction: { alignSelf: "center", marginTop: 16 },
  cartBarOuter: { position: "absolute", left: 16, right: 16 },
  cartBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.brandPrimary,
  },
  cartCount: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  cartCountText: { fontFamily: fonts.pixel, fontSize: 9, color: colors.onSurfaceInverse },
  cartBarLabel: { flex: 1, fontFamily: fonts.pixel, fontSize: 10, color: colors.onBrandPrimary },
  cartBarTotal: { fontFamily: fonts.pixel, fontSize: 10, color: colors.onBrandPrimary },
}));
