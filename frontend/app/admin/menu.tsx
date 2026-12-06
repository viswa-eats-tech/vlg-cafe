import { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import Ionicons from "@react-native-vector-icons/ionicons";
import {
  API_URL,
  adminAuthorizationHeaders,
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  imageUrl,
} from "@/src/api";
import { uploadForm } from "@/src/utils/upload";
import { fmtPrice } from "@/src/utils/format";
import type { MenuItem } from "@/src/types";
import { useToast } from "@/src/components/Toast";
import { Chip, EmptyState, LoadingDots, PixelButton, PixelCard, SectionHeader } from "@/src/components/ui";
import { makeStyles, useTheme } from "@/src/theme";
import { fonts } from "@/src/fonts";
import { AdminGate, useAdminAuth } from "@/src/components/AdminGate";

type EditorOption = { label: string; delta: string };
type EditorGroup = { name: string; type: "single" | "multi"; options: EditorOption[] };
type EditorState = {
  id: string | null;
  name: string;
  category: string;
  price: string;
  description: string;
  image_url: string;
  groups: EditorGroup[];
};

function emptyEditor(category = ""): EditorState {
  return { id: null, name: "", category, price: "", description: "", image_url: "", groups: [] };
}

function toEditor(item: MenuItem): EditorState {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    price: String(item.price),
    description: item.description,
    image_url: item.image_url,
    groups: item.customizations.map((g) => ({
      name: g.name,
      type: g.type,
      options: g.options.map((o) => ({ label: o.label, delta: String(o.price_delta) })),
    })),
  };
}

export default function AdminMenuScreen() {
  return (
    <AdminGate>
      <AdminMenuContent />
    </AdminGate>
  );
}

function AdminMenuContent() {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { logout } = useAdminAuth();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: items, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["menu"],
    queryFn: () => apiGet<MenuItem[]>("/menu"),
  });
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmId) return;
    const t = setTimeout(() => setConfirmId(null), 2500);
    return () => clearTimeout(t);
  }, [confirmId]);

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/menu/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu"] });
      toast.show("Item removed from the menu", "info");
    },
    onError: (e) => toast.show(e.message || "Could not remove item", "error"),
  });

  const toggleMutation = useMutation({
    mutationFn: (item: MenuItem) =>
      apiPut<MenuItem>(`/menu/${item.id}`, {
        name: item.name,
        description: item.description,
        category: item.category,
        price: item.price,
        image_url: item.image_url,
        customizations: item.customizations,
        available: !item.available,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu"] }),
    onError: (e) => toast.show(e.message || "Could not update item", "error"),
  });

  const grouped = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const it of items ?? []) {
      const arr = map.get(it.category) ?? [];
      arr.push(it);
      map.set(it.category, arr);
    }
    return Array.from(map.entries());
  }, [items]);

  const categories = grouped.map(([c]) => c);

  const onDelete = (item: MenuItem) => {
    if (confirmId === item.id) {
      setConfirmId(null);
      removeMutation.mutate(item.id);
    } else {
      setConfirmId(item.id);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <View style={styles.headRow}>
        <Pressable testID="back-to-kitchen-link" onPress={() => router.replace("/admin")} hitSlop={8} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
        </Pressable>
        <View style={styles.headTitles}>
          <Text style={styles.title}>MENU MANAGER</Text>
          <Text style={styles.subtitle}>DISHES, PRICES, PHOTOS & OPTIONS</Text>
        </View>
        <PixelButton
          label="ADD"
          icon="add"
          small
          onPress={() => setEditor(emptyEditor())}
          testID="add-item-button"
        />
        <Pressable
          testID="admin-logout-button"
          accessibilityRole="button"
          accessibilityLabel="Sign out of admin"
          onPress={logout}
          style={styles.logoutBtn}
        >
          <Ionicons name="lock-closed" size={16} color={colors.onSurface} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
      >
        {isLoading ? <LoadingDots label="LOADING MENU" /> : null}
        {!isLoading && (items ?? []).length === 0 ? (
          <EmptyState icon="restaurant" title="EMPTY MENU" message="Add your first diner specialty!" />
        ) : null}
        {grouped.map(([category, catItems]) => (
          <View key={category}>
            <SectionHeader title={category} />
            {catItems.map((item) => (
              <PixelCard key={item.id} style={styles.rowCard}>
                <View style={styles.rowBody}>
                  <Image
                    source={{ uri: imageUrl(item.image_url) }}
                    style={styles.rowImg}
                    contentFit="cover"
                    recyclingKey={item.id}
                  />
                  <View style={styles.rowInfo}>
                    <Text numberOfLines={1} style={styles.rowName}>
                      {item.name}
                    </Text>
                    <Text style={styles.rowPrice}>{fmtPrice(item.price)}</Text>
                    <Pressable
                      testID={`availability-toggle-${item.id}`}
                      onPress={() => toggleMutation.mutate(item)}
                      style={[
                        styles.availChip,
                        {
                          backgroundColor: item.available ? colors.brandTertiary : colors.surfaceTertiary,
                          borderColor: item.available ? colors.brandSecondary : colors.divider,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.availText,
                          { color: item.available ? colors.onBrandTertiary : colors.muted },
                        ]}
                      >
                        {item.available ? "AVAILABLE" : "SOLD OUT"}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.rowActions}>
                    <Pressable
                      testID={`edit-item-${item.id}`}
                      onPress={() => setEditor(toEditor(item))}
                      style={[styles.iconBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="create" size={15} color={colors.onSurface} />
                    </Pressable>
                    <Pressable
                      testID={`delete-item-${item.id}`}
                      onPress={() => onDelete(item)}
                      style={[
                        styles.iconBtn,
                        { borderColor: colors.error, backgroundColor: confirmId === item.id ? colors.error : colors.surface },
                      ]}
                    >
                      {confirmId === item.id ? (
                        <Text style={styles.confirmText}>SURE?</Text>
                      ) : (
                        <Ionicons name="trash" size={15} color={colors.error} />
                      )}
                    </Pressable>
                  </View>
                </View>
              </PixelCard>
            ))}
          </View>
        ))}
      </ScrollView>

      <Modal visible={editor !== null} animationType="slide" onRequestClose={() => setEditor(null)}>
        {editor ? (
          <EditorForm key={editor.id ?? "new"} initial={editor} categories={categories} onClose={() => setEditor(null)} />
        ) : null}
      </Modal>
    </View>
  );
}

function EditorForm({
  initial,
  categories,
  onClose,
}: {
  initial: EditorState;
  categories: string[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<EditorState>(initial);
  const [uploading, setUploading] = useState(false);
  const [permDenied, setPermDenied] = useState(false);

  const upd = (patch: Partial<EditorState>) => setForm((f) => ({ ...f, ...patch }));
  const updGroup = (gi: number, patch: Partial<EditorGroup>) =>
    setForm((f) => ({ ...f, groups: f.groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)) }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        price: Number.parseFloat(form.price) || 0,
        image_url: form.image_url.trim(),
        available: true,
        customizations: form.groups
          .filter((g) => g.name.trim() && g.options.some((o) => o.label.trim()))
          .map((g) => ({
            name: g.name.trim(),
            type: g.type,
            options: g.options
              .filter((o) => o.label.trim())
              .map((o) => ({ label: o.label.trim(), price_delta: Number.parseFloat(o.delta) || 0 })),
          })),
      };
      if (!payload.name || !payload.category || payload.price <= 0) {
        throw new Error("Name, category and a price above 0 are required");
      }
      return form.id ? apiPut<MenuItem>(`/menu/${form.id}`, payload) : apiPost<MenuItem>("/menu", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu"] });
      onClose();
      toast.show(form.id ? "Item updated" : "Item added to the menu", "success");
    },
    onError: (e) => toast.show(e.message || "Could not save item", "error"),
  });

  const pickImage = async () => {
    try {
      if (Platform.OS !== "web") {
        const current = await ImagePicker.getMediaLibraryPermissionsAsync();
        if (!current.granted) {
          if (!current.canAskAgain) {
            setPermDenied(true);
            return;
          }
          const req = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!req.granted) {
            setPermDenied(!req.canAskAgain);
            return;
          }
        }
      }
      setPermDenied(false);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.7,
        allowsEditing: true,
        aspect: [4, 3],
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      setUploading(true);
      const res = await uploadForm(`${API_URL}/upload`, {
        headers: adminAuthorizationHeaders(),
        files: {
          file: { uri: asset.uri, name: asset.fileName ?? "photo.jpg", mimeType: asset.mimeType ?? "image/jpeg" },
        },
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.detail || "Upload failed");
      upd({ image_url: body.url });
      toast.show("Photo uploaded", "success");
    } catch (e: any) {
      toast.show(e?.message || "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={[styles.editorRoot, { paddingTop: insets.top }]}>
      <View style={styles.editorHead}>
        <Pressable testID="item-editor-close" onPress={onClose} hitSlop={8} style={styles.backBtn}>
          <Ionicons name="close" size={20} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.editorTitle}>{form.id ? "EDIT ITEM" : "NEW ITEM"}</Text>
        <View style={{ width: 36 }} />
      </View>
      <KeyboardAwareScrollView
        bottomOffset={90}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.editorContent, { paddingBottom: insets.bottom + 32 }]}
      >
        <View style={styles.previewWrap}>
          {form.image_url ? (
            <Image source={{ uri: imageUrl(form.image_url) }} style={styles.previewImg} contentFit="cover" />
          ) : (
            <View style={styles.previewPlaceholder}>
              <Ionicons name="image" size={26} color={colors.muted} />
              <Text style={styles.previewHint}>NO PHOTO YET</Text>
            </View>
          )}
        </View>
        <View style={styles.photoRow}>
          <PixelButton
            label={uploading ? "UPLOADING…" : "PICK PHOTO"}
            icon="images"
            small
            variant="secondary"
            onPress={pickImage}
            disabled={uploading}
            testID="pick-photo-button"
          />
          <Text style={styles.photoHint}>or paste a link below</Text>
        </View>
        {permDenied ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>Photo library access is blocked. Enable it in Settings to upload photos.</Text>
            <PixelButton
              label="OPEN SETTINGS"
              small
              variant="danger"
              onPress={() => Linking.openSettings()}
              testID="open-settings-button"
              style={styles.permBtn}
            />
          </View>
        ) : null}
        <Text style={styles.fieldLabel}>PHOTO URL</Text>
        <TextInput
          testID="image-url-input"
          value={form.image_url}
          onChangeText={(t) => upd({ image_url: t })}
          style={styles.input}
          placeholder="https://…"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
        />
        <Text style={styles.fieldLabel}>NAME</Text>
        <TextInput
          testID="item-name-input"
          value={form.name}
          onChangeText={(t) => upd({ name: t })}
          style={styles.input}
          placeholder="e.g. Crispy Golden Fries"
          placeholderTextColor={colors.muted}
          maxLength={80}
        />
        <Text style={styles.fieldLabel}>CATEGORY</Text>
        <TextInput
          testID="item-category-input"
          value={form.category}
          onChangeText={(t) => upd({ category: t })}
          style={styles.input}
          placeholder="e.g. Sides"
          placeholderTextColor={colors.muted}
          maxLength={40}
        />
        {categories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickCats}>
            {categories.map((c) => (
              <Chip
                key={c}
                label={c.toUpperCase()}
                selected={form.category.trim().toLowerCase() === c.toLowerCase()}
                onPress={() => upd({ category: c })}
                testID={`category-quick-${c.toLowerCase().replace(/\s+/g, "-")}`}
              />
            ))}
          </ScrollView>
        ) : null}
        <Text style={styles.fieldLabel}>PRICE</Text>
        <TextInput
          testID="item-price-input"
          value={form.price}
          onChangeText={(t) => upd({ price: t.replace(/[^0-9.]/g, "") })}
          style={styles.input}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.muted}
        />
        <Text style={styles.fieldLabel}>DESCRIPTION</Text>
        <TextInput
          testID="item-description-input"
          value={form.description}
          onChangeText={(t) => upd({ description: t })}
          style={[styles.input, styles.textarea]}
          placeholder="Short tasty description"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={400}
        />

        <Text style={styles.sectionLabel}>CUSTOMIZATIONS</Text>
        <Text style={styles.sectionHint}>
          Groups like Portion Size (single pick) or Add-ons (multiple picks) with price changes.
        </Text>
        {form.groups.map((group, gi) => (
          <PixelCard key={gi} style={styles.groupCard}>
            <View style={styles.groupHead}>
              <TextInput
                testID={`group-name-input-${gi}`}
                value={group.name}
                onChangeText={(t) => updGroup(gi, { name: t })}
                style={styles.groupNameInput}
                placeholder="Group name (e.g. Portion Size)"
                placeholderTextColor={colors.muted}
                maxLength={40}
              />
              <Pressable testID={`remove-group-${gi}`} onPress={() => upd({ groups: form.groups.filter((_, i) => i !== gi) })} hitSlop={8}>
                <Ionicons name="trash" size={16} color={colors.error} />
              </Pressable>
            </View>
            <View style={styles.typeRow}>
              <Chip
                label="SINGLE"
                selected={group.type === "single"}
                onPress={() => updGroup(gi, { type: "single" })}
                testID={`group-type-${gi}-single`}
              />
              <Chip
                label="MULTI"
                selected={group.type === "multi"}
                onPress={() => updGroup(gi, { type: "multi" })}
                testID={`group-type-${gi}-multi`}
              />
            </View>
            {group.options.map((opt, oi) => (
              <View key={oi} style={styles.optionRow}>
                <TextInput
                  testID={`option-label-${gi}-${oi}`}
                  value={opt.label}
                  onChangeText={(t) =>
                    updGroup(gi, {
                      options: group.options.map((o, j) => (j === oi ? { ...o, label: t } : o)),
                    })
                  }
                  style={[styles.input, styles.optionLabelInput]}
                  placeholder="Option (e.g. Large)"
                  placeholderTextColor={colors.muted}
                  maxLength={40}
                />
                <TextInput
                  testID={`option-delta-${gi}-${oi}`}
                  value={opt.delta}
                  onChangeText={(t) =>
                    updGroup(gi, {
                      options: group.options.map((o, j) => (j === oi ? { ...o, delta: t.replace(/[^0-9.-]/g, "") } : o)),
                    })
                  }
                  style={[styles.input, styles.optionDeltaInput]}
                  keyboardType="numbers-and-punctuation"
                  placeholder="+0"
                  placeholderTextColor={colors.muted}
                />
                <Pressable
                  testID={`remove-option-${gi}-${oi}`}
                  onPress={() =>
                    updGroup(gi, { options: group.options.filter((_, j) => j !== oi) })
                  }
                  hitSlop={8}
                  style={styles.optionRemove}
                >
                  <Ionicons name="close" size={16} color={colors.muted} />
                </Pressable>
              </View>
            ))}
            <PixelButton
              label="ADD OPTION"
              small
              variant="secondary"
              icon="add"
              onPress={() => updGroup(gi, { options: [...group.options, { label: "", delta: "0" }] })}
              testID={`add-option-${gi}`}
              style={styles.addOptionBtn}
            />
          </PixelCard>
        ))}
        <PixelButton
          label="ADD CUSTOMIZATION GROUP"
          small
          variant="secondary"
          icon="options"
          onPress={() =>
            upd({ groups: [...form.groups, { name: "", type: "single", options: [{ label: "", delta: "0" }] }] })
          }
          testID="add-customization-group"
          style={styles.addGroupBtn}
        />

        <PixelButton
          label={form.id ? "SAVE CHANGES" : "ADD TO MENU"}
          icon="checkmark"
          onPress={() => save.mutate()}
          disabled={save.isPending}
          testID="item-editor-save"
          style={styles.saveBtn}
        />
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 16 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  backBtn: {
    width: 36,
    height: 36,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtn: {
    width: 40,
    height: 40,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  headTitles: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: fonts.serifSemi,
    fontSize: 18,
    color: colors.onSurface,
  },
  subtitle: { fontFamily: fonts.serif, fontSize: 11, color: colors.muted, marginTop: 4 },
  listContent: { paddingBottom: 40 },
  rowCard: { marginBottom: 12 },
  rowBody: { flexDirection: "row", padding: 10, gap: 10, alignItems: "center" },
  rowImg: {
    width: 52,
    height: 52,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceTertiary,
  },
  rowInfo: { flex: 1, gap: 5 },
  rowName: { fontFamily: fonts.serifSemi, fontSize: 14, color: colors.onSurface },
  rowPrice: { fontFamily: fonts.serifSemi, fontSize: 13, color: colors.brandPrimary },
  availChip: {
    alignSelf: "flex-start",
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  availText: { fontFamily: fonts.serifSemi, fontSize: 10 },
  rowActions: { gap: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  confirmText: { fontFamily: fonts.serifSemi, fontSize: 10, color: colors.onError },
  // editor
  editorRoot: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: 16 },
  editorHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 },
  editorTitle: { fontFamily: fonts.serifSemi, fontSize: 18, color: colors.onSurface },
  editorContent: { paddingBottom: 32 },
  previewWrap: {
    height: 160,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceTertiary,
    marginBottom: 12,
  },
  previewImg: { width: "100%", height: "100%" },
  previewPlaceholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  previewHint: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  photoHint: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted },
  permBox: {
    borderWidth: 2,
    borderColor: colors.error,
    backgroundColor: colors.surfaceSecondary,
    padding: 12,
    marginBottom: 16,
    gap: 10,
  },
  permText: { fontFamily: fonts.serif, fontSize: 13, color: colors.onSurface, lineHeight: 19 },
  permBtn: { alignSelf: "flex-start" },
  fieldLabel: { fontFamily: fonts.serifSemi, fontSize: 12, color: colors.onSurfaceTertiary, marginBottom: 8, marginTop: 4 },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: 46,
    paddingHorizontal: 12,
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.onSurface,
    paddingVertical: 10,
  },
  textarea: { minHeight: 84, textAlignVertical: "top", lineHeight: 20 },
  quickCats: { gap: 8, paddingVertical: 10, flexShrink: 0 },
  sectionLabel: {
    fontFamily: fonts.serifSemi,
    fontSize: 14,
    color: colors.onSurface,
    marginTop: 24,
    marginBottom: 6,
  },
  sectionHint: { fontFamily: fonts.serif, fontSize: 12, color: colors.muted, lineHeight: 17, marginBottom: 12 },
  groupCard: { marginBottom: 14 },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  groupNameInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: 42,
    paddingHorizontal: 10,
    fontFamily: fonts.serifSemi,
    fontSize: 13,
    color: colors.onSurface,
  },
  typeRow: { flexDirection: "row", gap: 8, marginVertical: 10 },
  optionRow: { flexDirection: "row", gap: 8, marginBottom: 8, alignItems: "center" },
  optionLabelInput: { flex: 1, minHeight: 42 },
  optionDeltaInput: { width: 84, minHeight: 42 },
  optionRemove: { width: 30, alignItems: "center" },
  addOptionBtn: { alignSelf: "flex-start", marginTop: 4 },
  addGroupBtn: { alignSelf: "flex-start", marginTop: 4 },
  saveBtn: { marginTop: 24 },
}));
