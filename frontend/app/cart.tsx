import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, {
  FadeInDown,
  FadeInRight,
  FadeInUp,
  FadeOutLeft,
  LinearTransition,
} from "react-native-reanimated";
import { Image } from "expo-image";
import Ionicons from "@react-native-vector-icons/ionicons";
import { apiPost, imageUrl } from "@/src/api";
import { fmtPrice } from "@/src/utils/format";
import type { Order } from "@/src/types";
import { lineTotal, useStore, type CartLine } from "@/src/store";
import { useToast } from "@/src/components/Toast";
import { EmptyState, PixelButton, PixelCard } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import { storage } from "@/src/utils/storage";

const NAME_KEY = "vlg_customer_name";

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { lines, total, updateQty, removeLine, clearCart, addActiveOrder } = useStore();
  const [name, setName] = useState("");

  useEffect(() => {
    storage.getItem(NAME_KEY, "").then((v) => {
      if (v) setName(v);
    });
  }, []);

  const placeOrder = useMutation({
    mutationFn: async () => {
      const customerName = name.trim();
      const payload = {
        ...(customerName ? { customer_name: customerName } : {}),
        items: lines.map((l) => ({
          menu_item_id: l.item.id,
          quantity: l.qty,
          options: Object.entries(l.selections).flatMap(([group, labels]) =>
            (labels ?? []).map((label) => {
              const g = l.item.customizations.find((cg) => cg.name === group);
              const opt = g?.options.find((o) => o.label === label);
              return { group, label, price_delta: opt?.price_delta ?? 0 };
            }),
          ),
        })),
      };
      return apiPost<Order>("/orders", payload);
    },
    onSuccess: async (order) => {
      const saved = await addActiveOrder(order.id);
      clearCart();
      storage.setItem(NAME_KEY, name.trim());
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.show(
        saved ? "Order sent to the kitchen!" : "Order placed, but this device could not save its order history.",
        saved ? "success" : "error",
      );
      router.replace("/orders");
    },
    onError: (e) => toast.show(e.message || "Could not place order", "error"),
  });

  if (lines.length === 0) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
        <Animated.Text entering={FadeInDown.springify()} style={styles.title}>YOUR CART</Animated.Text>
        <Animated.View entering={FadeInUp.delay(120).springify()}>
          <EmptyState
            icon="fast-food"
            title="CART EMPTY"
            action={
              <PixelButton
                label="BROWSE MENU"
                icon="restaurant"
                onPress={() => router.replace("/")}
                testID="cart-browse-button"
                style={styles.emptyAction}
              />
            }
          />
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }}
      >
        <Animated.View entering={FadeInDown.springify()} style={styles.headRow}>
          <Pressable testID="cart-back-button" onPress={() => router.back()} hitSlop={8} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
          </Pressable>
          <Text style={styles.title}>YOUR CART</Text>
        </Animated.View>

        <View style={styles.list}>
          {lines.map((line, index) => (
            <CartLineRow
              key={line.key}
              line={line}
              index={index}
              onQty={(qty) => updateQty(line.key, qty)}
              onRemove={() => removeLine(line.key)}
            />
          ))}
        </View>

        <Animated.View entering={FadeInUp.delay(180).duration(450)} style={styles.nameBlock}>
          <Text style={styles.fieldLabel}>YOUR NAME (OPTIONAL)</Text>
          <View style={styles.nameInputWrap}>
            <TextInput
              testID="cart-name-input"
              value={name}
              onChangeText={setName}
              placeholder="Optional"
              placeholderTextColor={colors.muted}
              maxLength={30}
              autoCapitalize="words"
              style={styles.nameInput}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(260).duration(450)} layout={LinearTransition.springify()} style={styles.totalRow}>
          <Text style={styles.totalLabel}>GRAND TOTAL</Text>
          <Text style={styles.totalValue}>{fmtPrice(total)}</Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(340).duration(450)}>
          <PixelButton
            label={`PLACE ORDER — ${fmtPrice(total)}`}
            icon="flame"
            onPress={() => placeOrder.mutate()}
            disabled={placeOrder.isPending}
            testID="place-order-button"
            style={styles.placeBtn}
          />
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );
}

function CartLineRow({
  line,
  index,
  onQty,
  onRemove,
}: {
  line: CartLine;
  index: number;
  onQty: (qty: number) => void;
  onRemove: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const summary = Object.entries(line.selections)
    .flatMap(([group, labels]) => (labels ?? []).map((label) => `${group}: ${label}`))
    .join(" • ");
  return (
    <Animated.View
      entering={FadeInRight.delay(Math.min(index, 5) * 70).duration(400)}
      exiting={FadeOutLeft.duration(180)}
      layout={LinearTransition.springify().damping(18)}
    >
      <PixelCard style={styles.lineCard} testID={`cart-line-${index}`}>
        <View style={styles.lineRow}>
          <Image
            source={{ uri: imageUrl(line.item.image_url) }}
            style={styles.lineImg}
            contentFit="cover"
            recyclingKey={line.key}
          />
          <View style={styles.lineInfo}>
            <Text numberOfLines={1} style={styles.lineName}>
              {line.item.name}
            </Text>
            {summary ? <Text numberOfLines={2} style={styles.lineOptions}>{summary}</Text> : null}
            <Text style={styles.lineUnit}>{fmtPrice(lineTotal(line) / line.qty)} each</Text>
          </View>
          <View style={styles.lineActions}>
            <View style={styles.stepper}>
              <Pressable
                testID={`cart-qty-down-${index}`}
                onPress={() => onQty(line.qty - 1)}
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="remove" size={14} color={colors.onSurface} />
              </Pressable>
              <Text style={styles.stepValue}>{line.qty}</Text>
              <Pressable
                testID={`cart-qty-up-${index}`}
                onPress={() => onQty(line.qty + 1)}
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="add" size={14} color={colors.onSurface} />
              </Pressable>
            </View>
            <Text style={styles.lineTotal}>{fmtPrice(lineTotal(line))}</Text>
            <Pressable testID={`cart-remove-${index}`} onPress={onRemove} hitSlop={8}>
              <Ionicons name="trash" size={15} color={colors.error} />
            </Pressable>
          </View>
        </View>
      </PixelCard>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 16 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  backBtn: {
    width: 36,
    height: 36,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.pixel,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.onSurface,
  },
  list: { gap: 12 },
  lineCard: {},
  lineRow: { flexDirection: "row", padding: 10, gap: 10 },
  lineImg: {
    width: 52,
    height: 52,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceTertiary,
  },
  lineInfo: { flex: 1 },
  lineName: { fontFamily: fonts.serifSemi, fontSize: 14, color: colors.onSurface },
  lineOptions: { fontFamily: fonts.serif, fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 15 },
  lineUnit: { fontFamily: fonts.serif, fontSize: 11, color: colors.onSurfaceTertiary, marginTop: 3 },
  lineActions: { alignItems: "flex-end", justifyContent: "space-between", gap: 6 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    width: 30,
    height: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  stepValue: { fontFamily: fonts.pixel, fontSize: 10, color: colors.onSurface, minWidth: 18, textAlign: "center" },
  lineTotal: { fontFamily: fonts.pixel, fontSize: 9, color: colors.brandPrimary },
  nameBlock: { marginTop: 20 },
  fieldLabel: { fontFamily: fonts.pixel, fontSize: 8, color: colors.onSurfaceTertiary, marginBottom: 8 },
  nameInputWrap: {
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  nameInput: { flex: 1, fontFamily: fonts.serif, fontSize: 14, color: colors.onSurface, paddingVertical: 0 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: colors.border,
  },
  totalLabel: { fontFamily: fonts.pixel, fontSize: 9, color: colors.onSurfaceTertiary },
  totalValue: { fontFamily: fonts.pixel, fontSize: 14, color: colors.brandPrimary },
  placeBtn: { marginTop: 16 },
  emptyAction: { alignSelf: "center", marginTop: 16 },
}));
