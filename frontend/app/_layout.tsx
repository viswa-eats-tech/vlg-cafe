import { useEffect, useState } from "react";
import { LogBox, StyleSheet, View } from "react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { AdminAuthProvider } from "@/src/components/AdminGate";
import { queryClient } from "@/src/query-client";
import { ToastProvider } from "@/src/components/Toast";
import { CartStoreProvider } from "@/src/store";
import { OpeningSplash } from "@/src/components/OpeningSplash";

LogBox.ignoreAllLogs(true);

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [showOpeningSplash, setShowOpeningSplash] = useState(true);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(() => setShowOpeningSplash(false), 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AdminAuthProvider>
            <ToastProvider>
              <CartStoreProvider>
                <KeyboardProvider>
                  <StatusBar style="dark" />
                  <Stack screenOptions={{ headerShown: false }} />
                  {showOpeningSplash ? (
                    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                      <OpeningSplash />
                    </View>
                  ) : null}
                </KeyboardProvider>
              </CartStoreProvider>
            </ToastProvider>
          </AdminAuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
