import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { apiPost, setAdminAuthExpiredHandler, setAdminToken } from "@/src/api";
import { PixelButton, PixelCard } from "@/src/components/ui";
import { fonts } from "@/src/fonts";
import { makeStyles, useTheme } from "@/src/theme";

type AdminAuthValue = {
  authenticated: boolean;
  login: (password: string) => Promise<void>;
  logout: () => void;
};

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const logout = useCallback(() => {
    setAdminToken(null);
    setToken(null);
    queryClient.removeQueries({ queryKey: ["admin-orders"] });
  }, [queryClient]);

  useEffect(() => {
    setAdminAuthExpiredHandler(logout);
    return () => setAdminAuthExpiredHandler(null);
  }, [logout]);

  const login = useCallback(async (password: string) => {
    setAdminToken(null);
    const result = await apiPost<{ access_token: string }>("/admin/login", { password });
    if (!result.access_token) throw new Error("Admin login did not return a session.");
    setAdminToken(result.access_token);
    setToken(result.access_token);
  }, []);

  const value = useMemo(
    () => ({ authenticated: token !== null, login, logout }),
    [token, login, logout],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthValue {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error("useAdminAuth must be used within AdminAuthProvider.");
  return context;
}

export function AdminGate({ children }: { children: ReactNode }) {
  const { authenticated } = useAdminAuth();
  return authenticated ? <>{children}</> : <AdminLoginScreen />;
}

function AdminLoginScreen() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { login } = useAdminAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      await login(password);
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        <PixelCard style={styles.card}>
          <Text style={styles.eyebrow}>STAFF ACCESS</Text>
          <Text style={styles.brand}>VLG CAFE</Text>
          <Text style={styles.title}>ADMIN SIGN IN</Text>
          <Text style={styles.description}>Enter the cafe admin password to continue.</Text>
          <Text style={styles.label}>PASSWORD</Text>
          <TextInput
            testID="admin-password-input"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={onSubmit}
            placeholder="Admin password"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            returnKeyType="done"
            maxLength={512}
            style={styles.input}
          />
          {error ? (
            <Text testID="admin-login-error" accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <PixelButton
            testID="admin-login-button"
            label={busy ? "SIGNING IN" : "UNLOCK ADMIN"}
            icon="lock-closed"
            onPress={onSubmit}
            disabled={busy || password.length === 0}
            style={styles.button}
          />
          <Text style={styles.note}>Admin access is required for kitchen and menu changes.</Text>
        </PixelCard>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  scrollContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 28 },
  card: { padding: 20 },
  eyebrow: { fontFamily: fonts.serifSemi, fontSize: 12, color: colors.brandPrimary, letterSpacing: 1.2 },
  brand: { fontFamily: fonts.serifSemi, fontSize: 28, color: colors.onSurface, marginTop: 8 },
  title: { fontFamily: fonts.serifSemi, fontSize: 19, color: colors.onSurface, marginTop: 22 },
  description: { fontFamily: fonts.serif, fontSize: 14, color: colors.muted, marginTop: 6, lineHeight: 20 },
  label: { fontFamily: fonts.serifSemi, fontSize: 12, color: colors.onSurfaceTertiary, marginTop: 22, marginBottom: 8 },
  input: {
    minHeight: 48,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    fontFamily: fonts.serif,
    fontSize: 16,
    color: colors.onSurface,
  },
  error: { fontFamily: fonts.serif, fontSize: 13, color: colors.error, marginTop: 10, lineHeight: 18 },
  button: { marginTop: 18 },
  note: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted, marginTop: 16, lineHeight: 18 },
}));
