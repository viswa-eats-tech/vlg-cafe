import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import Ionicons from "@react-native-vector-icons/ionicons";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import type { CustomizationGroup, MenuItem } from "@/src/types";
import { imageUrl } from "@/src/api";
import { fmtDelta, fmtPrice } from "@/src/utils/format";
import { useStore } from "@/src/store";
import { useToast } from "./Toast";
import { PixelButton } from "./ui";

function initSelections(item: MenuItem): Record<string, string[]> {
  const sel: Record<string, string[]> = {};
  for (const g of item.customizations) {
    sel[g.name] = g.type === "single" && g.options.length > 0 ? [g.options[0].label] : [];
  }
  return sel;
}

export function ItemSheet({ item, onClose }: { item: MenuItem | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} testID="item-sheet-backdrop" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          {item ? <SheetContent key={item.id} item={item} onClose={onClose} /> : null}
        </View>
      </View>
    </Modal>
  );
}

function SheetContent({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { addItem } = useStore();
  const toast = useToast();
  const [selections, setSelections] = useState<Record<string, string[]>>(() => initSelections(item));
  const [qty, setQty] = useState(1);

  const unitPrice = useMemo(() => {
    let unit = item.price;
    for (const g of item.customizations) {
      for (const label of selections[g.name] ?? []) {
        unit += g.options.find((o) => o.label === label)?.price_delta ?? 0;
      }
    }
    return unit;
  }, [item, selections]);

  const toggle = (group: CustomizationGroup, label: string) => {
    setSelections((prev) => {
      const cur = prev[group.name] ?? [];
      if (group.type === "single") return { ...prev, [group.name]: [label] };
      return {
        ...prev,
        [group.name]: cur.includes(label) ? cur.filter((l) => l !== label) : [...cur, label],
      };
    });
  };

  const onAdd = () => {
    addItem(item, qty, selections);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    toast.show(`${item.name} added to cart`, "success");
    onClose();
  };

  return (
    <View style={styles.content}>
      <View style={styles.sheetHead}>
        <Text style={styles.sheetTitle}>PICK YOUR STYLE</Text>
        <Pressable testID="item-sheet-close" onPress={onClose} hitSlop={8} style={styles.closeBtn}>
          <Ionicons name="close" size={18} color={colors.onSurface} />
        </Pressable>
      </View>
      <View style={styles.summaryRow}>
        <Image source={{ uri: imageUrl(item.image_url) }} style={styles.summaryImg} contentFit="cover" />
        <View style={styles.summaryInfo}>
          <Text numberOfLines={1} style={styles.summaryName}>
            {item.name}
          </Text>
          <Text numberOfLines={2} style={styles.summaryDesc}>
            {item.description}
          </Text>
          <Text style={styles.summaryPrice}>{fmtPrice(item.price)}</Text>
        </View>
      </View>
      <ScrollView style={styles.groupsScroll} contentContainerStyle={styles.groupsContent}>
        {item.customizations.map((group) => (
          <View key={group.name} style={styles.groupBlock}>
            <Text style={styles.groupName}>{group.name.toUpperCase()}</Text>
            <View style={styles.optionsWrap}>
              {group.options.map((option) => {
                const selected = (selections[group.name] ?? []).includes(option.label);
                return (
                  <Pressable
                    key={option.label}
                    testID={`option-${group.name}-${option.label}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                    onPress={() => toggle(group, option.label)}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: selected ? colors.brandPrimary : colors.surface,
                        borderColor: selected ? colors.brandPrimary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionLabel,
                        { color: selected ? colors.onBrandPrimary : colors.onSurfaceSecondary },
                      ]}
                    >
                      {option.label}
                      {option.price_delta ? ` ${fmtDelta(option.price_delta)}` : ""}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <View style={styles.qtyRow}>
          <Text style={styles.groupName}>QTY</Text>
          <View style={styles.qtyStepper}>
            <Pressable
              testID="item-sheet-qty-down"
              onPress={() => setQty((q) => Math.max(1, q - 1))}
              style={[styles.qtyBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="remove" size={16} color={colors.onSurface} />
            </Pressable>
            <Text style={styles.qtyValue}>{qty}</Text>
            <Pressable
              testID="item-sheet-qty-up"
              onPress={() => setQty((q) => Math.min(30, q + 1))}
              style={[styles.qtyBtn, { borderColor: colors.border }]}
            >
              <Ionicons name="add" size={16} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <PixelButton
        testID="item-sheet-add-button"
        label={`ADD TO CART — ${fmtPrice(unitPrice * qty)}`}
        onPress={onAdd}
        style={styles.addCta}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(26, 21, 18, 0.65)",
  },
  sheet: {
    maxHeight: "85%",
    borderTopWidth: 2,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  content: { paddingHorizontal: 16, paddingTop: 16 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { fontFamily: fonts.pixel, fontSize: 10, color: colors.onSurface },
  closeBtn: {
    width: 36,
    height: 36,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  summaryRow: { flexDirection: "row", gap: 12, marginTop: 14 },
  summaryImg: {
    width: 64,
    height: 64,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceTertiary,
  },
  summaryInfo: { flex: 1, justifyContent: "center", gap: 3 },
  summaryName: { fontFamily: fonts.serifSemi, fontSize: 16, color: colors.onSurface },
  summaryDesc: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted, lineHeight: 17 },
  summaryPrice: { fontFamily: fonts.pixel, fontSize: 9, color: colors.brandPrimary },
  groupsScroll: { marginTop: 6 },
  groupsContent: { paddingBottom: 8 },
  groupBlock: { marginTop: 16 },
  groupName: { fontFamily: fonts.pixel, fontSize: 8, color: colors.onSurfaceTertiary, marginBottom: 8 },
  optionsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionChip: {
    borderWidth: 2,
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: "center",
    flexShrink: 0,
  },
  optionLabel: { fontFamily: fonts.serifSemi, fontSize: 13 },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 20,
    marginBottom: 16,
  },
  qtyStepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  qtyBtn: {
    width: 40,
    height: 40,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  qtyValue: { fontFamily: fonts.pixel, fontSize: 12, color: colors.onSurface, minWidth: 24, textAlign: "center" },
  addCta: {},
}));
