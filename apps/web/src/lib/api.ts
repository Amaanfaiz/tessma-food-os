import "server-only";

/**
 * The only way the web app talks to the API. Runs on the Next.js server only, so the staff
 * session token never reaches browser JavaScript. Never throws: callers get a result to handle.
 */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

export type StaffRole = "admin" | "manager" | "brand_manager" | "kitchen" | "driver";
export type StaffUser = { id: string; name: string; email: string; role: StaffRole };
export type Named = { id: string; name: string };
/** `looksAfter`: what a brand manager has; null for everyone else. */
export type Me = { user: StaffUser & { mustChangePassword: boolean }; tenant: Named; looksAfter: { kitchen: Named; brand: Named } | null };
/** An account on the staff screen. `locationIds` is empty for admins, who may open every kitchen. `canChange` false: they also work in a kitchen that isn't yours. */
export type StaffAccount = StaffUser & { isActive: boolean; mustChangePassword: boolean; locationIds: string[]; brand: Named | null; canChange: boolean };
export type IssuedPassword = { staff: StaffAccount; temporaryPassword: string };
export type Company = { id: string; name: string };
export type Brand = {
  id: string;
  companyId: string;
  slug: string;
  name: string;
  description: string;
  primaryColor: string;
  picture: string | null;
  photo: string | null;
  isActive: boolean;
};
export type Location = {
  id: string;
  companyId: string;
  slug: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  /** null = customers see none. */
  phone: string | null;
  timeZone: string;
  isActive: boolean;
  autoAccept: boolean;
  brandIds: string[];
};
/** Opening hours and slot rules of a location. A weekday that is missing is closed. */
export type CollectionSettings = {
  leadMinutes: number;
  slotMinutes: number;
  daysAhead: number;
  /** Most orders for one collection time; null = no limit. */
  maxOrders: number | null;
  /** Every so many open orders add so many minutes; null = they don't. */
  busy: { orders: number; minutes: number } | null;
  hours: { weekday: number; opens: string; closes: string }[];
};
/** Different hours on one date. `hours: null` = closed all day. */
export type SpecialDay = {
  date: string;
  hours: { opens: string; closes: string } | null;
  /** Orders already taken for that date outside its hours. */
  affectedOrders: number;
};
export type SignInData = { token: string; expiresAt: string; user: StaffUser & { mustChangePassword: boolean } };
export type TaxRate = { id: string; name: string; rateBps: number; isActive: boolean };
export type Product = {
  id: string;
  brandId: string;
  categoryId: string;
  name: string;
  description: string;
  pricePence: number;
  taxRateId: string;
  vatRateBps: number;
  allergens: string[];
  diets: string[];
  spice: string[];
  picture: string | null;
  photo: string | null;
  isAvailable: boolean;
  sortOrder: number;
  modifierGroupIds: string[];
};
export type Modifier = { id: string; name: string; priceDeltaPence: number; allergens: string[]; isAvailable: boolean; sortOrder: number };
export type ModifierGroup = {
  id: string;
  brandId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  modifiers: Modifier[];
};
export type Category = { id: string; brandId: string; name: string; sortOrder: number };
export type Menu = { brandId: string; categories: (Category & { products: Product[] })[]; modifierGroups: ModifierGroup[] };

export type FieldIssue = { path: string; message: string };
export type ApiFailure = { ok: false; status: number; code: string; message: string; details: FieldIssue[] };
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** `cacheable`: leave caching to the caller's `"use cache"` scope (public storefront reads only). */
type RequestOptions = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown; token?: string; /** Proof of who placed an order. */ orderKey?: string; cacheable?: boolean; timeoutMs?: number };

export async function apiRequest<T>(path: string, { method = "GET", body, token, orderKey, cacheable = false, timeoutMs = 5000 }: RequestOptions = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orderKey) headers["X-Order-Key"] = orderKey;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      ...(cacheable ? {} : { cache: "no-store" as const }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false, status: 0, code: "unreachable", message: "The API is not reachable.", details: [] };
  }
  if (res.status === 204) return { ok: true, data: undefined as T };
  const json: unknown = await res.json().catch(() => null);
  if (res.ok && isObject(json) && "data" in json) return { ok: true, data: json.data as T };
  const error = isObject(json) && isObject(json.error) ? json.error : {};
  return {
    ok: false,
    status: res.status,
    code: typeof error.code === "string" ? error.code : "unexpected_response",
    message: typeof error.message === "string" ? error.message : `The API answered ${res.status}.`,
    details: Array.isArray(error.details) ? error.details.filter(isFieldIssue) : [],
  };
}

const isFieldIssue = (v: unknown): v is FieldIssue =>
  isObject(v) && typeof v.path === "string" && typeof v.message === "string";

export type ApiHealth = { ok: true; time: string } | { ok: false; reason: string };

/** Asks the API whether it is up (public route). */
export async function getApiHealth(): Promise<ApiHealth> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    const body: unknown = await res.json().catch(() => null);
    if (res.status === 200 && isObject(body) && body.status === "ok" && typeof body.time === "string") {
      return { ok: true, time: body.time };
    }
    return { ok: false, reason: `API answered ${res.status}` };
  } catch {
    return { ok: false, reason: "API is not reachable" };
  }
}
