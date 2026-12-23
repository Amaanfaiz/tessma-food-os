"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiRequest } from "@/lib/api";
import type { FormState } from "@/lib/forms";
import type { OrderDetail } from "@/lib/order-types";
import { SIGN_IN_PATH } from "@/lib/session";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";
import type { TillOrderInput, TillReceipt, TillResult } from "@/lib/till";

/** Sends an order from the till. Safe to repeat with the same key; the API decides the price and checks access (ADR 0022). */
export async function placeTillOrderAction(locationId: string, order: TillOrderInput): Promise<TillResult> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<TillReceipt>(`/v1/locations/${encodeURIComponent(locationId)}/till/orders`, { method: "POST", token, body: order });
  if (result.ok) return { ok: true, order: result.data };
  if (result.status === 401) redirect(SIGN_IN_PATH);
  if (result.code === "basket_changed") refresh(); // brings the new menu and prices
  const details = result.details ?? [];
  return {
    ok: false,
    code: result.code,
    message: result.status === 0 ? "No connection. Try again: the order can’t be sent twice." : result.message,
    fieldErrors: result.code === "validation_failed" ? Object.fromEntries(details.map((d) => [d.path, d.message])) : undefined,
    orderId: result.code === "already_ordered" ? details.find((d) => d.path === "orderId")?.message : undefined,
  };
}

/** Takes the money for an order that is paid when it is collected. */
export async function takePaymentAction(orderId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const method = String(formData.get("method") ?? "");
  const result = await apiRequest<OrderDetail>(`/v1/orders/${encodeURIComponent(orderId)}/payment`, { method: "POST", token, body: { method } });
  refresh(); // also when refused: show how the order stands now
  return result.ok ? { status: "saved", attempt: prev.attempt + 1 } : failedState(result, {}, prev);
}
