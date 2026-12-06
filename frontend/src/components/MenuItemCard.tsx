import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Image } from "expo-image";
import Ionicons from "@react-native-vector-icons/ionicons";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import type { MenuItem } from "@/src/types";
import { imageUrl } from "@/src/api";
import { fmtPrice } from "@/src/utils/format";
import { PixelCard } from "./ui";

export function MenuItemCard({
  item,
  index,
  onPress,
  onQuickAdd,
}: {
  item: MenuItem;
  index: number;
  onPress: () => void;
  onQuickAdd: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const compact = useWindowDimensions().width < 380;
  const hasOptions = item.customizations.length > 0;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 60).duration(320)}>
      <PixelCard style={styles.card}>
        <Pressable
          testID={`menu-item-card-${item.id}`}
          onPress={onPress}
          style={[styles.row, compact && styles.rowCompact]}
        >
          <View style={[styles.imgWrap, compact && styles.imgWrapCompact]}>
            <Image
              source={{ uri: imageUrl(item.image_url) }}
              style={styles.img}
              contentFit="cover"
              placeholder={{ blurhash: "L6PZfSi_.AyE_3t7t7R**0o#DgR4" }}
              recyclingKey={item.id}
              transition={200}
            />
          </View>
          <View style={styles.info}>
            <Text numberOfLines={1} style={[styles.name, compact && styles.nameCompact]}>
              {item.name}
            </Text>
            <Text numberOfLines={2} style={[styles.desc, compact && styles.descCompact]}>
              {item.description}
            </Text>
            <View style={styles.metaRow}>
              <Text style={styles.price}>{fmtPrice(item.price)}</Text>
              {hasOptions ? (
                <View style={styles.badge}>
                  <Ionicons name="options" size={9} color={colors.onBrandTertiary} />
                  <Text style={styles.badgeText}>CUSTOM</Text>
                </View>
              ) : null}
            </View>
          </View>
          <View style={[styles.addWrap, compact && styles.addWrapCompact]}>
            <Pressable
              testID={`menu-item-add-${item.id}`}
              onPress={hasOptions ? onPress : onQuickAdd}
              disabled={!item.available}
              style={({ pressed }) => [
                styles.addBtn,
                compact && styles.addBtnCompact,
                {
                  opacity: pressed ? 0.7 : 1,
                  backgroundColor: item.available ? colors.brandPrimary : colors.surfaceTertiary,
                  borderColor: item.available ? colors.border : colors.divider,
                },
              ]}
            >
              <Text
                style={[
                  styles.addText,
                  compact && styles.addTextCompact,
                  { color: item.available ? colors.onBrandPrimary : colors.muted },
                ]}
              >
                {!item.available ? "SOLD OUT" : hasOptions ? "PICK" : "ADD"}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </PixelCard>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { marginBottom: 14 },
  row: { flexDirection: "row", padding: 10, gap: 12, alignItems: "stretch" },
  rowCompact: { padding: 8, gap: 8 },
  imgWrap: {
    width: 88,
    height: 88,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceTertiary,
  },
  imgWrapCompact: { width: 64, height: 64 },
  img: { width: "100%", height: "100%" },
  info: { flex: 1, justifyContent: "space-between", paddingVertical: 2 },
  name: { fontFamily: fonts.serifSemi, fontSize: 15, color: colors.onSurface },
  nameCompact: { fontSize: 14 },
  desc: {
    fontFamily: fonts.serif,
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
    marginTop: 2,
  },
  descCompact: { fontSize: 11, lineHeight: 15 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  price: { fontFamily: fonts.pixel, fontSize: 10, color: colors.brandPrimary },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandTertiary,
    borderWidth: 1,
    borderColor: colors.brandSecondary,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badgeText: { fontFamily: fonts.pixel, fontSize: 6, color: colors.onBrandTertiary },
  addWrap: { justifyContent: "center", width: 74 },
  addWrapCompact: { width: 58 },
  addBtn: {
    minHeight: 44,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  addBtnCompact: { minHeight: 40, paddingHorizontal: 3 },
  addText: { fontFamily: fonts.pixel, fontSize: 8, textAlign: "center" },
  addTextCompact: { fontSize: 7 },
}));
