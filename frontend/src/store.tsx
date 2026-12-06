import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { storage } from "@/src/utils/storage";
import type { MenuItem } from "@/src/types";

// Cart line: a menu item + chosen customization labels + quantity.
// Lines with the same item+selection signature merge (quantity stacks).
export type CartLine = {
  key: string;
  item: MenuItem;
  qty: number;
  selections: Record<string, string[]>;
};

const CART_KEY = "vlg_cart_v1";
const ORDERS_KEY = "vlg_active_orders_v1";

function signature(itemId: string, selections: Record<string, string[]>): string {
  const parts = Object.keys(selections)
    .sort()
    .filter((g) => (selections[g] ?? []).length > 0)
    .map((g) => `${g}:${[...selections[g]].sort().join(",")}`);
  return `${itemId}#${parts.join("|")}`;
}

export function lineTotal(line: CartLine): number {
  const deltas = Object.entries(line.selections).flatMap(([group, labels]) =>
    (labels ?? []).map(
      (label) =>
        line.item.customizations
          .find((cg) => cg.name === group)
          ?.options.find((o) => o.label === label)?.price_delta ?? 0,
    ),
  );
  const unit = line.item.price + deltas.reduce((a, b) => a + b, 0);
  return unit * line.qty;
}

type StoreShape = {
  ready: boolean;
  lines: CartLine[];
  count: number;
  total: number;
  addItem: (item: MenuItem, qty: number, selections: Record<string, string[]>) => void;
  updateQty: (key: string, qty: number) => void;
  removeLine: (key: string) => void;
  clearCart: () => void;
  activeOrderIds: string[];
  addActiveOrder: (id: string) => Promise<boolean>;
  dismissOrders: (ids: string[]) => void;
};

const StoreContext = createContext<StoreShape | null>(null);

export function CartStoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [activeOrderIds, setActiveOrderIds] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const rawCart = await storage.getItem(CART_KEY, "");
      if (rawCart) {
        try {
          setLines(JSON.parse(rawCart));
        } catch {}
      }
      const rawOrders = await storage.getItem(ORDERS_KEY, "");
      if (rawOrders) {
        try {
          setActiveOrderIds(JSON.parse(rawOrders));
        } catch {}
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) storage.setItem(CART_KEY, JSON.stringify(lines));
  }, [lines, ready]);

  useEffect(() => {
    if (ready) storage.setItem(ORDERS_KEY, JSON.stringify(activeOrderIds));
  }, [activeOrderIds, ready]);

  const addItem = useCallback((item: MenuItem, qty: number, selections: Record<string, string[]>) => {
    const key = signature(item.id, selections);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, qty: Math.min(l.qty + qty, 30) } : l));
      }
      return [...prev, { key, item, qty, selections }];
    });
  }, []);

  const updateQty = useCallback((key: string, qty: number) => {
    setLines((prev) =>
      qty <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) => (l.key === key ? { ...l, qty: Math.min(qty, 30) } : l)),
    );
  }, []);

  const removeLine = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const clearCart = useCallback(() => setLines([]), []);

  const addActiveOrder = useCallback(async (id: string) => {
    const next = activeOrderIds.includes(id) ? activeOrderIds : [...activeOrderIds, id];
    const persisted = await storage.setItem(ORDERS_KEY, JSON.stringify(next));
    setActiveOrderIds(next);
    return persisted;
  }, [activeOrderIds]);

  const dismissOrders = useCallback((ids: string[]) => {
    setActiveOrderIds((prev) => prev.filter((id) => !ids.includes(id)));
  }, []);

  const value = useMemo<StoreShape>(() => {
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const total = lines.reduce((n, l) => n + lineTotal(l), 0);
    return {
      ready,
      lines,
      count,
      total,
      addItem,
      updateQty,
      removeLine,
      clearCart,
      activeOrderIds,
      addActiveOrder,
      dismissOrders,
    };
  }, [ready, lines, activeOrderIds, addItem, updateQty, removeLine, clearCart, addActiveOrder, dismissOrders]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreShape {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside CartStoreProvider");
  return ctx;
}
