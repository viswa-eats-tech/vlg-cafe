import { Platform, Text } from "react-native";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import Ionicons from "@react-native-vector-icons/ionicons";
import { fonts } from "@/src/fonts";
import { makeStyles, useTheme } from "@/src/theme";
import { usesNativeTabs } from "@/src/navigation";

export default function TabsLayout() {
  const { colors } = useTheme();
  const styles = useStyles();

  if (usesNativeTabs) {
    return (
      <NativeTabs>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf="house.fill" />
          <NativeTabs.Trigger.Label>Menu</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="orders">
          <NativeTabs.Trigger.Icon sf="receipt" />
          <NativeTabs.Trigger.Label>Orders</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          ...(Platform.OS === "web" ? { height: 64 } : {}),
          backgroundColor: colors.surfaceInverse,
          borderTopWidth: 2,
          borderTopColor: colors.borderStrong,
        },
        tabBarItemStyle: { alignSelf: "center" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarLabel: ({ focused }) => (
            <Text style={[styles.tabLabel, { color: focused ? colors.onSurfaceInverse : colors.muted }]}>
              MENU
            </Text>
          ),
          tabBarIcon: ({ focused }) => (
            <Ionicons name="restaurant" size={20} color={focused ? colors.onSurfaceInverse : colors.muted} />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          tabBarLabel: ({ focused }) => (
            <Text style={[styles.tabLabel, { color: focused ? colors.onSurfaceInverse : colors.muted }]}>
              ORDERS
            </Text>
          ),
          tabBarIcon: ({ focused }) => (
            <Ionicons name="receipt" size={20} color={focused ? colors.onSurfaceInverse : colors.muted} />
          ),
        }}
      />
    </Tabs>
  );
}

const useStyles = makeStyles(() => ({
  tabLabel: { fontFamily: fonts.pixel, fontSize: 8 },
}));
