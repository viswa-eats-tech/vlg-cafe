import { useEffect, useMemo, useRef } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeInDown, FadeInRight, FadeInUp, ZoomIn } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import Ionicons from "@react-native-vector-icons/ionicons";
import { apiGet } from "@/src/api";
import { fmtPrice, orderTime, shortId } from "@/src/utils/format";
import type { Order } from "@/src/types";
import { useStore } from "@/src/store";
import { LoadingDots, PixelButton, PixelCard, PulsingDot } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const router = useRouter();
  const { ready, activeOrderIds, dismissOrders } = useStore();
  const ids = activeOrderIds.join(",");
  const notifiedRef = useRef<Set<string>>(new Set());

  const { data, isLoading } = useQuery({
    queryKey: ["orders", ids],
    queryFn: () => apiGet<Order[]>(`/orders?ids=${ids}`),
    refetchInterval: 4000,
    enabled: ready && activeOrderIds.length > 0,
  });

  const orders = useMemo(
    () => (data ?? []).filter((o) => activeOrderIds.includes(o.id)),
    [data, activeOrderIds],
  );
  const pending = orders.filter((o) => o.status === "pending");
  const finished = orders.filter((o) => o.status === "finished");
  const finishedIds = finished.map((f) => f.id).join(",");

  // Drop ids the server no longer knows about (e.g. a database reset).
  useEffect(() => {
    if (!data) return;
    const missing = activeOrderIds.filter((id) => !data.some((o) => o.id === id));
    if (missing.length > 0) dismissOrders(missing);
  }, [data, activeOrderIds, dismissOrders]);

  // Celebrate once per finished order.
  useEffect(() => {
    const fresh = finished.filter((o) => !notifiedRef.current.has(o.id));
    if (fresh.length > 0) {
      fresh.forEach((o) => notifiedRef.current.add(o.id));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedIds]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <Animated.View entering={FadeInDown.duration(420).springify()} style={styles.pageHeader}>
        <Text style={styles.title}>MY ORDERS</Text>
        {orders.length > 0 ? (
          <View style={styles.activeCount}>
            <Text style={styles.activeCountText}>{orders.length} ACTIVE</Text>
          </View>
        ) : null}
      </Animated.View>
      <View style={styles.headerRule}>
        <View style={styles.headerRuleAccent} />
      </View>
      {finished.length > 0 ? (
        <ReadyBanner onGotIt={() => dismissOrders([finished[0].id])} />
      ) : null}
      <FlatList
        data={pending}
        keyExtractor={(o) => o.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 75).springify().damping(16)}>
            <PendingCard order={item} />
          </Animated.View>
        )}
        ListEmptyComponent={
          !ready ? (
            <LoadingDots label="RESTORING YOUR ORDERS" />
          ) : activeOrderIds.length === 0 ? (
            <EmptyOrders onBrowse={() => router.navigate("/")} />
          ) : isLoading ? (
            <LoadingDots label="CHECKING THE KITCHEN" />
          ) : undefined
        }
      />
    </View>
  );
}

function ReadyBanner({ onGotIt }: { onGotIt: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Animated.View entering={ZoomIn.springify().damping(14)} testID="order-ready-banner">
      <PixelCard style={styles.bannerCard}>
        <View style={[styles.bannerInner, { backgroundColor: colors.success }]}>
          <Text style={styles.bannerTitle}>ORDER READY!</Text>
          <PixelButton
            label="GOT IT"
            variant="secondary"
            small
            onPress={onGotIt}
            testID="order-ready-got-it"
            style={styles.bannerBtn}
          />
        </View>
      </PixelCard>
    </Animated.View>
  );
}

function EmptyOrders({ onBrowse }: { onBrowse: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInUp.delay(100).springify()} style={styles.emptyState}>
      <View style={styles.emptyIconBox}>
        <Ionicons name="receipt-outline" size={34} color={colors.brandPrimary} />
      </View>
      <Text style={styles.emptyTitle}>NO ACTIVE ORDERS</Text>
      <View style={styles.emptyDivider} />
      <PixelButton
        label="BROWSE MENU"
        icon="restaurant"
        onPress={onBrowse}
        testID="orders-browse-button"
        style={styles.emptyAction}
      />
    </Animated.View>
  );
}

function PendingCard({ order }: { order: Order }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PixelCard style={styles.orderCard} testID={`order-card-${order.id}`}>
      <View style={styles.orderInner}>
        <View style={styles.orderHead}>
          <View style={[styles.statusBadge, { backgroundColor: colors.brandTertiary }]}>
            <PulsingDot color={colors.brandPrimary} />
            <Text style={[styles.statusBadgeText, { color: colors.onBrandTertiary }]}>IN THE KITCHEN</Text>
          </View>
          <Text style={styles.orderMeta}>
            #{shortId(order.id)}{"\n"}{orderTime(order.created_at)}
          </Text>
        </View>
        <Text style={styles.customer}>{order.customer_name}</Text>
        {order.items.map((it, i) => (
          <Animated.View key={i} entering={FadeInRight.delay(i * 55).duration(350)} style={styles.itemRow}>
            <View style={styles.itemQty}>
              <Text style={styles.itemQtyText}>{it.quantity}×</Text>
            </View>
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{it.name}</Text>
              {it.options.length > 0 ? (
                <Text style={styles.itemOptions}>
                  {it.options.map((o) => `${o.group}: ${o.label}`).join(" • ")}
                </Text>
              ) : null}
            </View>
            <Text style={styles.itemPrice}>{fmtPrice(it.line_total)}</Text>
          </Animated.View>
        ))}
        <Animated.View entering={FadeInUp.delay(order.items.length * 55).duration(350)} style={styles.totalRow}>
          <Text style={styles.totalLabel}>TOTAL</Text>
          <Text style={styles.totalValue}>{fmtPrice(order.total)}</Text>
        </Animated.View>
      </View>
    </PixelCard>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 16 },
  pageHeader: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: {
    fontFamily: fonts.serifSemi,
    fontSize: 25,
    fontWeight: "700",
    letterSpacing: 0.4,
    color: colors.onSurface,
  },
  activeCount: {
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  activeCountText: { fontFamily: fonts.pixel, fontSize: 7, color: colors.onSurfaceSecondary },
  headerRule: { height: 2, backgroundColor: colors.divider, marginTop: 10, marginBottom: 16 },
  headerRuleAccent: { width: 44, height: 2, backgroundColor: colors.brandPrimary },
  list: { flexGrow: 1, paddingBottom: 40 },
  emptyState: { flex: 1, minHeight: 360, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  emptyIconBox: {
    width: 76,
    height: 76,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  emptyTitle: {
    fontFamily: fonts.serifSemi,
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: 0.3,
    color: colors.onSurface,
  },
  emptyDivider: { width: 36, height: 3, backgroundColor: colors.brandPrimary, marginTop: 14, marginBottom: 18 },
  emptyAction: { width: 190 },
  bannerCard: { marginBottom: 16 },
  bannerInner: { padding: 16, gap: 8 },
  bannerTitle: { fontFamily: fonts.pixel, fontSize: 12, color: colors.onSuccess },
  bannerBtn: { alignSelf: "flex-start", marginTop: 4 },
  orderCard: { marginBottom: 18 },
  orderInner: { padding: 14 },
  orderHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    paddingBottom: 12,
    marginBottom: 12,
  },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 9, paddingVertical: 7 },
  statusBadgeText: { fontFamily: fonts.pixel, fontSize: 7 },
  orderMeta: { fontFamily: fonts.serif, fontSize: 11, color: colors.muted, textAlign: "right", lineHeight: 16 },
  customer: { fontFamily: fonts.serifSemi, fontSize: 19, fontWeight: "700", color: colors.onSurface, marginBottom: 12 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.divider },
  itemQty: {
    width: 32,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandPrimary,
  },
  itemQtyText: { fontFamily: fonts.pixel, fontSize: 9, color: colors.onBrandPrimary },
  itemInfo: { flex: 1 },
  itemName: { fontFamily: fonts.serifSemi, fontSize: 15, fontWeight: "700", color: colors.onSurface },
  itemOptions: { fontFamily: fonts.serif, fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 16 },
  itemPrice: { fontFamily: fonts.serifSemi, fontSize: 14, fontWeight: "700", color: colors.onSurface },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 2,
    borderTopColor: colors.border,
    marginTop: 12,
    paddingTop: 12,
  },
  totalLabel: { fontFamily: fonts.pixel, fontSize: 8, color: colors.onSurfaceSecondary },
  totalValue: { fontFamily: fonts.serifSemi, fontSize: 18, fontWeight: "700", color: colors.brandPrimary },
}));
