import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Animated, { FadeInDown } from "react-native-reanimated";
import Ionicons from "@react-native-vector-icons/ionicons";
import { apiGet, apiPost } from "@/src/api";
import { fmtPrice, orderTime, shortId } from "@/src/utils/format";
import type { Order } from "@/src/types";
import { useToast } from "@/src/components/Toast";
import { EmptyState, LoadingDots, PixelButton, PixelCard, PulsingDot } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import { AdminGate, useAdminAuth } from "@/src/components/AdminGate";

export default function AdminKitchenScreen() {
  return (
    <AdminGate>
      <AdminKitchenContent />
    </AdminGate>
  );
}

function AdminKitchenContent() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { logout } = useAdminAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: () => apiGet<Order[]>("/orders?status=pending"),
    refetchInterval: 5000,
  });
  const orders = data ?? [];

  const finish = useMutation({
    mutationFn: (id: string) => apiPost<Order>(`/orders/${id}/finish`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.show("Order finished — customer notified", "success");
    },
    onError: (e) => toast.show(e.message || "Could not finish order", "error"),
  });

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <View style={styles.headRow}>
        <View style={styles.headLeft}>
          <View style={styles.liveRow}>
            <PulsingDot color={colors.success} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
          <Text style={styles.title}>KITCHEN</Text>
          <Text style={styles.subtitle}>ORDERS STACK FIRST-IN, FIRST-OUT</Text>
        </View>
        <View style={styles.headerActions}>
          <PixelButton
            label="MENU"
            icon="grid"
            small
            variant="secondary"
            onPress={() => router.replace("/admin/menu")}
            testID="admin-menu-link"
          />
          <Pressable
            testID="admin-logout-button"
            accessibilityRole="button"
            accessibilityLabel="Sign out of admin"
            onPress={logout}
            style={styles.logoutBtn}
          >
            <Ionicons name="lock-closed" size={16} color={colors.onSurface} />
          </Pressable>
        </View>
      </View>

      <View style={styles.countRow}>
        <Text style={styles.countText}>
          {orders.length} {orders.length === 1 ? "ORDER" : "ORDERS"} PENDING
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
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
      >
        {isLoading ? <LoadingDots label="LOADING KITCHEN QUEUE" /> : null}
        {!isLoading && orders.length === 0 ? (
          <EmptyState
            icon="fast-food"
            title="ALL CAUGHT UP"
            message="No pending orders in the kitchen queue."
          />
        ) : null}
        {orders.map((order, index) => (
          <Animated.View key={order.id} entering={FadeInDown.delay(Math.min(index, 6) * 60).duration(300)}>
            <KitchenCard order={order} onFinish={(id) => finish.mutate(id)} busy={finish.isPending} />
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

function KitchenCard({
  order,
  onFinish,
  busy,
}: {
  order: Order;
  onFinish: (id: string) => void;
  busy: boolean;
}) {
  const styles = useStyles();
  return (
    <PixelCard style={styles.orderCard} testID={`order-card-${order.id}`}>
      <View style={styles.orderHead}>
        <View style={styles.idBox}>
          <Text style={styles.idText}>#{shortId(order.id)}</Text>
        </View>
        <Text style={styles.customer}>{order.customer_name}</Text>
        <Text style={styles.time}>{orderTime(order.created_at)}</Text>
      </View>
      {order.items.map((it, i) => (
        <View key={i} style={styles.itemRow}>
          <Text style={styles.itemQty}>{it.quantity}×</Text>
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{it.name}</Text>
            {it.options.length > 0 ? (
              <Text style={styles.itemOptions}>
                {it.options.map((o) => `${o.group}: ${o.label}`).join(" • ")}
              </Text>
            ) : null}
          </View>
          <Text style={styles.itemPrice}>{fmtPrice(it.line_total)}</Text>
        </View>
      ))}
      <View style={styles.footRow}>
        <Text style={styles.totalLabel}>TOTAL</Text>
        <Text style={styles.totalValue}>{fmtPrice(order.total)}</Text>
        <PixelButton
          label="FINISH ORDER"
          icon="checkmark"
          variant="success"
          small
          onPress={() => onFinish(order.id)}
          disabled={busy}
          testID={`order-finish-${order.id}`}
          style={styles.finishBtn}
        />
      </View>
    </PixelCard>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 16 },
  headRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoutBtn: {
    width: 40,
    height: 40,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  headLeft: { flex: 1, minWidth: 0, gap: 8 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveText: { fontFamily: fonts.serifSemi, fontSize: 12, color: colors.success },
  title: {
    fontFamily: fonts.serifSemi,
    fontSize: 24,
    color: colors.onSurface,
  },
  subtitle: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted },
  countRow: {
    marginTop: 14,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 8,
    alignItems: "center",
  },
  countText: { fontFamily: fonts.serifSemi, fontSize: 12, color: colors.onSurfaceSecondary },
  list: { paddingBottom: 40, paddingTop: 8 },
  orderCard: { marginBottom: 16 },
  orderHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  idBox: {
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceInverse,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  idText: { fontFamily: fonts.serifSemi, fontSize: 11, color: colors.onSurfaceInverse },
  customer: { flex: 1, fontFamily: fonts.serifSemi, fontSize: 17, color: colors.onSurface },
  time: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted },
  itemRow: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  itemQty: { fontFamily: fonts.serifSemi, fontSize: 13, color: colors.onSurface, width: 30 },
  itemInfo: { flex: 1 },
  itemName: { fontFamily: fonts.serifSemi, fontSize: 14, color: colors.onSurface },
  itemOptions: { fontFamily: fonts.serif, fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 16 },
  itemPrice: { fontFamily: fonts.serifSemi, fontSize: 13, color: colors.onSurface },
  footRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    marginTop: 8,
    paddingTop: 12,
  },
  totalLabel: { fontFamily: fonts.serifSemi, fontSize: 11, color: colors.onSurfaceTertiary },
  totalValue: { fontFamily: fonts.serifSemi, fontSize: 15, color: colors.brandPrimary, flex: 1 },
  finishBtn: { flex: 1, marginLeft: 8 },
}));
