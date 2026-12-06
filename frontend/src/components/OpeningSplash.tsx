import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  SlideInLeft,
  SlideInRight,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";

export function OpeningSplash() {
  const styles = useStyles();
  const { colors } = useTheme();
  const offset = useSharedValue(-54);
  const tilt = useSharedValue(0);

  useEffect(() => {
    offset.value = withRepeat(
      withTiming(54, { duration: 850, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    tilt.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 500, easing: Easing.inOut(Easing.quad) }),
        withTiming(8, { duration: 500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
  }, [offset, tilt]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));

  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.screen} testID="app-opening-splash">
      <Animated.View entering={SlideInLeft.duration(650)} style={[styles.edge, styles.edgeTop]} />
      <Animated.View entering={SlideInRight.duration(650)} style={[styles.edge, styles.edgeBottom]} />
      <Animated.View entering={ZoomIn.springify().damping(14).stiffness(110)} style={styles.card}>
        <Animated.View style={[styles.pixelMark, markStyle]}>
          {[
            [12, 0],
            [26, 0],
            [5, 10],
            [12, 10],
            [19, 10],
            [26, 10],
            [5, 17],
            [12, 17],
            [19, 17],
            [26, 17],
            [5, 24],
            [12, 24],
            [19, 24],
            [26, 24],
            [33, 24],
            [12, 31],
            [19, 31],
            [26, 31],
          ].map(([left, top], index) => (
            <View
              key={index}
              style={[
                styles.pixel,
                { left, top },
                index < 2 && styles.steamPixel,
              ]}
            />
          ))}
        </Animated.View>
        <Animated.Text entering={FadeInUp.delay(180).duration(500)} style={styles.title}>
          VLG CAFE
        </Animated.Text>
        <Animated.Text entering={FadeInUp.delay(320).duration(500)} style={styles.subtitle}>
          FRESH FROM THE KITCHEN
        </Animated.Text>
        <View style={styles.divider} />
        <View style={styles.track}>
          <Animated.View style={[styles.progress, { backgroundColor: colors.brandPrimary }, barStyle]} />
        </View>
        <Animated.Text entering={FadeInUp.delay(450).duration(500)} style={styles.loading}>
          LOADING MENU...
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  edge: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 8,
    backgroundColor: colors.brandPrimary,
  },
  edgeTop: { top: 0 },
  edgeBottom: { bottom: 0 },
  card: {
    width: "86%",
    maxWidth: 360,
    alignItems: "center",
    paddingVertical: 36,
    paddingHorizontal: 20,
    borderWidth: 3,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  pixelMark: { width: 42, height: 40, marginBottom: 20 },
  pixel: { position: "absolute", width: 7, height: 7, backgroundColor: colors.brandPrimary },
  steamPixel: { backgroundColor: colors.borderStrong },
  title: {
    fontFamily: fonts.pixel,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 2,
    color: colors.onSurface,
  },
  subtitle: {
    marginTop: 12,
    fontFamily: fonts.pixel,
    fontSize: 8,
    letterSpacing: 0.5,
    color: colors.muted,
    textAlign: "center",
  },
  divider: { width: 52, height: 3, marginTop: 24, marginBottom: 18, backgroundColor: colors.brandPrimary },
  track: {
    width: 150,
    height: 12,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
    overflow: "hidden",
  },
  progress: { width: 38, height: 8 },
  loading: {
    marginTop: 12,
    fontFamily: fonts.pixel,
    fontSize: 8,
    color: colors.onSurfaceSecondary,
  },
}));
