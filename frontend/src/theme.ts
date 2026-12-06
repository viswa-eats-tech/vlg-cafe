// Design tokens for VLG Cafe — retro 90s pixel arcade x warm vintage menu paper.
// Keys align with the project's design tokens. Light theme only.
import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  // Surfaces: aged parchment and cream tones
  surface: "#FDFBF7",
  onSurface: "#2C221E",
  surfaceSecondary: "#F5EFEB",
  onSurfaceSecondary: "#3D312C",
  surfaceTertiary: "#EAE3D9",
  onSurfaceTertiary: "#4A3E38",
  surfaceInverse: "#1A1512",
  onSurfaceInverse: "#FDFBF9",
  muted: "#7A6E65",

  // Brand: terracotta diner accents
  brand: "#C85A32",
  onBrand: "#FFFDF9",
  brandPrimary: "#B84218",
  onBrandPrimary: "#FFFDF9",
  brandSecondary: "#D47A55",
  onBrandSecondary: "#2C221E",
  brandTertiary: "#F2D5CB",
  onBrandTertiary: "#7A260C",

  // Status: semantic only
  success: "#3D7A4F",
  onSuccess: "#FFFFFF",
  warning: "#C27803",
  onWarning: "#FFFFFF",
  error: "#B82E2E",
  onError: "#FFFFFF",
  info: "#2E6BB8",
  onInfo: "#FFFFFF",

  // Lines
  border: "#2C221E",
  borderStrong: "#1A1512",
  divider: "#D9CEBF",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

type NamedStyles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(
  factory: (colors: ThemeColors) => T & NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
