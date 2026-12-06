import dayjs from "dayjs";

// Change here if the cafe uses a different currency.
export const CURRENCY = "₹";

export function fmtPrice(n: number): string {
  const v = Math.round(n * 100) / 100;
  return `${CURRENCY}${Number.isInteger(v) ? v : v.toFixed(2)}`;
}

export function fmtDelta(n: number): string {
  return `${n >= 0 ? "+" : "-"}${CURRENCY}${Math.abs(Math.round(n * 100) / 100)}`;
}

export function shortId(id: string): string {
  return id.slice(-4).toUpperCase();
}

export function orderTime(iso: string): string {
  return dayjs(iso).format("hh:mm A");
}
