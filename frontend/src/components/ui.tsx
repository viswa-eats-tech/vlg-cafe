import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Ionicons from "@react-native-vector-icons/ionicons";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

// ---------------------------------------------------------------------------
// PixelCard — 2px chunky border with an offset hard shadow (retro print block)
// ---------------------------------------------------------------------------
export function PixelCard({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const styles = useStyles();
  return (
    <View testID={testID} style={style}>
      <View style={styles.cardShadow} />
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// PixelButton — chunky CTA that "presses into" the page
// ---------------------------------------------------------------------------
export function PixelButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  testID,
  style,
  small,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "success" | "danger" | "secondary";
  icon?: IconName;
  disabled?: boolean;
  testID?: string;
  style?: ViewStyle;
  small?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  const bg =
    variant === "primary"
      ? colors.brandPrimary
      : variant === "success"
        ? colors.success
        : variant === "danger"
          ? colors.error
          : colors.surface;
  const fg = variant === "secondary" ? colors.onSurface : colors.onBrandPrimary;
  const down = pressed && !disabled;
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={style}
    >
      <View style={styles.btnWrap}>
        <View
          style={[
            styles.btnShadow,
            { transform: [{ translateX: down ? 1 : 3 }, { translateY: down ? 1 : 3 }] },
          ]}
        />
        <View
          style={[
            styles.btnBody,
            small && styles.btnBodySmall,
            { backgroundColor: bg, opacity: disabled ? 0.5 : 1 },
          ]}
        >
          {icon ? <Ionicons name={icon} size={small ? 12 : 15} color={fg} /> : null}
          <Text style={[styles.btnLabel, small && styles.btnLabelSmall, { color: fg }]}>{label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Chip — fixed 36pt filter chip; selected changes color only
// ---------------------------------------------------------------------------
export function Chip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: selected ? colors.brandPrimary : colors.surface, borderColor: selected ? colors.brandPrimary : colors.border },
      ]}
    >
      <Text style={[styles.chipLabel, { color: selected ? colors.onBrandPrimary : colors.onSurfaceSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// SearchBar
// ---------------------------------------------------------------------------
export function SearchBar({ value, onChangeText }: { value: string; onChangeText: (t: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.searchWrap}>
      <Ionicons name="search" size={16} color={colors.muted} />
      <TextInput
        testID="search-input"
        value={value}
        onChangeText={onChangeText}
        placeholder="SEARCH THE MENU…"
        placeholderTextColor={colors.muted}
        style={styles.searchInput}
        returnKeyType="search"
        maxLength={60}
      />
      {value.length > 0 ? (
        <Pressable testID="search-clear-button" onPress={() => onChangeText("")} hitSlop={8}>
          <Ionicons name="close" size={16} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// SectionHeader — pixel category divider
// ---------------------------------------------------------------------------
export function SectionHeader({ title }: { title: string }) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
      <View style={styles.sectionRule} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// PulsingDot — live indicator
// ---------------------------------------------------------------------------
export function PulsingDot({ color }: { color: string }) {
  const progress = useSharedValue(1);
  useEffect(() => {
    progress.value = withRepeat(
      withSequence(withTiming(0.25, { duration: 550 }), withTiming(1, { duration: 550 })),
      -1,
      false,
    );
  }, [progress]);
  const style = useAnimatedStyle(() => ({ opacity: progress.value }));
  return <Animated.View style={[{ width: 10, height: 10, backgroundColor: color }, style]} />;
}

// ---------------------------------------------------------------------------
// LoadingDots — bouncing pixel squares with an optional label
// ---------------------------------------------------------------------------
export function LoadingDots({ label }: { label?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.dotsWrap}>
      <View style={styles.dotsRow}>
        {[0, 1, 2].map((i) => (
          <PixelDot key={i} index={i} color={colors.brandPrimary} />
        ))}
      </View>
      {label ? <Text style={styles.dotsLabel}>{label}</Text> : null}
    </View>
  );
}

export function CafeLoader() {
  const styles = useStyles();
  const { colors } = useTheme();
  const progress = useSharedValue(-42);
  const iconScale = useSharedValue(1);

  useEffect(() => {
    progress.value = withRepeat(withTiming(42, { duration: 950, easing: Easing.inOut(Easing.quad) }), -1, true);
    iconScale.value = withRepeat(
      withSequence(withTiming(1.08, { duration: 500 }), withTiming(1, { duration: 500 })),
      -1,
      false,
    );
  }, [iconScale, progress]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value }] }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: iconScale.value }] }));

  return (
    <View style={styles.cafeLoader} testID="menu-loading">
      <Animated.View style={[styles.loaderIcon, iconStyle]}>
        <Ionicons name="flame" size={32} color={colors.brandPrimary} />
      </Animated.View>
      <Text style={styles.loaderTitle}>VLG CAFE</Text>
      <Text style={styles.loaderCaption}>FRESH FROM THE KITCHEN</Text>
      <View style={styles.loaderTrack}>
        <Animated.View style={[styles.loaderBar, barStyle]} />
      </View>
    </View>
  );
}

function PixelDot({ index, color }: { index: number; color: string }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(
      index * 150,
      withRepeat(
        withSequence(
          withTiming(-7, { duration: 280, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }),
        ),
        -1,
        false,
      ),
    );
  }, [index, progress]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: progress.value }] }));
  return <Animated.View style={[style, { width: 10, height: 10, backgroundColor: color, marginHorizontal: 4 }]} />;
}

// ---------------------------------------------------------------------------
// EmptyState
// ---------------------------------------------------------------------------
export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIconBox}>
        <Ionicons name={icon} size={26} color={colors.brandPrimary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMsg}>{message}</Text> : null}
      {action}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  cardShadow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.borderStrong,
    transform: [{ translateX: 3 }, { translateY: 3 }],
  },
  cardBody: {
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  btnWrap: { position: "relative" },
  btnShadow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.borderStrong,
  },
  btnBody: {
    borderWidth: 2,
    borderColor: colors.border,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnBodySmall: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 8 },
  btnLabel: { fontFamily: fonts.pixel, fontSize: 10 },
  btnLabelSmall: { fontSize: 8 },
  chip: {
    height: 36,
    borderWidth: 2,
    borderRadius: 0,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  chipLabel: { fontFamily: fonts.pixel, fontSize: 8 },
  searchWrap: {
    height: 48,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.onSurface,
    paddingVertical: 0,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 20,
    marginBottom: 12,
  },
  sectionTitle: { fontFamily: fonts.pixel, fontSize: 11, color: colors.onSurface },
  sectionRule: { flex: 1, height: 2, backgroundColor: colors.divider },
  dotsWrap: { alignItems: "center", paddingVertical: 32, gap: 12 },
  dotsRow: { flexDirection: "row", alignItems: "flex-end" },
  dotsLabel: { fontFamily: fonts.pixel, fontSize: 8, color: colors.muted },
  cafeLoader: { minHeight: 300, alignItems: "center", justifyContent: "center", gap: 12 },
  loaderIcon: {
    width: 72,
    height: 72,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  loaderTitle: { fontFamily: fonts.pixel, fontSize: 12, color: colors.onSurface, marginTop: 4 },
  loaderCaption: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted },
  loaderTrack: {
    width: 112,
    height: 8,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    overflow: "hidden",
    marginTop: 4,
  },
  loaderBar: { width: 38, height: 4, backgroundColor: colors.brandPrimary },
  emptyWrap: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 32, gap: 10 },
  emptyIconBox: {
    width: 64,
    height: 64,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: { fontFamily: fonts.pixel, fontSize: 11, color: colors.onSurface, textAlign: "center" },
  emptyMsg: {
    fontFamily: fonts.serif,
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
  },
}));
