import "server-only";
import { cookies } from "next/headers";
import { apiRequest, type ApiResult } from "./api";
import { getCustomerToken } from "./customer-session";
import { TENANT } from "./storefront";
import type { CustomerOrder } from "./storefront-types";

/**
 * Proof that this browser placed an order: the checkout's own key, which nobody else ever had (ADR 0041). A friend who opens the
 * page's link doesn't have it. Kept for two weeks, longer than any order takes, where scripts in the page can't read it.
 */
const COOKIE = (orderId: string) => `tessma_order_${orderId}`;
const TWO_WEEKS = 14 * 24 * 60 * 60;
const UUID = /^[0-9a-f-]{36}$/i;

/** Server actions only. */
export async function rememberOrder(orderId: string, key: string): Promise<void> {
  if (!UUID.test(orderId) || !UUID.test(key)) return;
  (await cookies()).set(COOKIE(orderId), key, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TWO_WEEKS });
}

/** This visitor's way in: as the browser that ordered, or as the account. */
export async function orderRequest<T>(orderId: string, rest = "", body?: object): Promise<ApiResult<T>> {
  const orderKey = UUID.test(orderId) ? (await cookies()).get(COOKIE(orderId))?.value : undefined;
  return apiRequest<T>(`/v1/storefront/${TENANT()}/orders/${encodeURIComponent(orderId)}${rest}`, { ...(rest && { method: "POST" as const, body, timeoutMs: 15_000 }), token: await getCustomerToken(), orderKey });
}

/** Never cached: the status changes, and it belongs to one customer. */
export async function getCustomerOrder(orderId: string): Promise<CustomerOrder | null> {
  const result = await orderRequest<CustomerOrder>(orderId);
  if (result.ok) return result.data;
  if (result.status === 404 || result.status === 400) return null;
  throw new Error(`Order read failed: ${result.status} ${result.code}`);
}
