const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "");
if (!BASE) throw new Error("EXPO_PUBLIC_BACKEND_URL is not set");

export const BACKEND_URL = BASE;
export const API_URL = `${BASE}/api`;

let adminToken: string | null = null;
let onAdminAuthExpired: (() => void) | null = null;

export function setAdminToken(token: string | null): void {
  adminToken = token;
}

export function setAdminAuthExpiredHandler(handler: (() => void) | null): void {
  onAdminAuthExpired = handler;
}

export function adminAuthorizationHeaders(): Record<string, string> {
  return adminToken ? { Authorization: `Bearer ${adminToken}` } : {};
}

/** Menu photos are either absolute URLs or backend-served /api/files paths. */
export function imageUrl(url: string): string {
  if (!url) return "";
  return url.startsWith("http") || url.startsWith("file") ? url : `${BASE}${url}`;
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { detail: text };
  }
  if (!res.ok) {
    if (res.status === 401 && adminToken) {
      adminToken = null;
      onAdminAuthExpired?.();
    }
    throw new Error(body?.detail || `Request failed (${res.status})`);
  }
  return body as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { headers: adminAuthorizationHeaders() });
  return parse<T>(res);
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminAuthorizationHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parse<T>(res);
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...adminAuthorizationHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return parse<T>(res);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: "DELETE",
    headers: adminAuthorizationHeaders(),
  });
  return parse<T>(res);
}
