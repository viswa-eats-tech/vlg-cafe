import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";

type ToastKind = "success" | "error" | "info";
type ToastData = { id: number; message: string; kind: ToastKind };

const ToastCtx = createContext<{ show: (message: string, kind?: ToastKind) => void }>({ show: () => {} });

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const show = useCallback((message: string, kind: ToastKind = "info") => {
    setToast({ id: Date.now(), message, kind });
  }, []);
  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      {toast ? <ToastHost key={toast.id} toast={toast} onDone={() => setToast(null)} /> : null}
    </ToastCtx.Provider>
  );
}

const ICONS: Record<ToastKind, React.ComponentProps<typeof Ionicons>["name"]> = {
  success: "checkmark-circle",
  error: "warning",
  info: "information-circle",
};

function ToastHost({ toast, onDone }: { toast: ToastData; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(2300),
      Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onDone();
    });
  }, [anim, onDone]);

  return (
    <Animated.View
      testID="toast"
      style={[
        styles.toast,
        { top: insets.top + 8, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] },
      ]}
      pointerEvents="none"
    >
      <Ionicons name={ICONS[toast.kind]} size={15} color={colors.onSurfaceInverse} />
      <Text style={styles.toastText}>{toast.message}</Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  toast: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceInverse,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 10,
    zIndex: 999,
    elevation: 10,
    maxWidth: "90%",
  },
  toastText: {
    fontFamily: fonts.serifSemi,
    fontSize: 13,
    color: colors.onSurfaceInverse,
  },
}));
