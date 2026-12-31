"use server";

import { refresh, updateTag } from "next/cache";
import { apiRequest } from "@/lib/api";
import type { FormState } from "@/lib/forms";
import type { NewMessage } from "@/lib/messages";
import type { KitchenOrder, KitchenWait, OrderDetail, Undo } from "@/lib/order-types";
import { STOREFRONT_TAG } from "@/lib/storefront-tag";
import type { OrdersOff } from "@/lib/storefront-types";
import { failedState, tokenOrSignIn } from "@/lib/staff-action";

export type OrderStep = { step: "accept"; allergiesRead?: boolean } | { step: "send_out" } | { step: "complete"; refreshPage?: boolean } | { step: "prep"; lineIds: string[]; to: "preparing" | "ready" };
/** `refused`: the order has moved on, so asking again won't help. */
export type OrderStepResult = { ok: true; order: KitchenOrder } | { ok: false; message: string; refused?: boolean };

/** Moves an order along. Any signed-in role may; the API checks the order's state and tenant (ADR 0006). */
export async function orderStepAction(orderId: string, change: OrderStep): Promise<OrderStepResult> {
  const token = await tokenOrSignIn();
  const path = { accept: "accept", prep: "prep", send_out: "send-out", complete: "complete" }[change.step];
  if (!path) return { ok: false, message: "Unknown step." };
  const body = change.step === "prep" ? { lineIds: change.lineIds, to: change.to } : change.step === "accept" ? { allergiesRead: change.allergiesRead } : undefined;
  const result = await send(token, orderId, path, body);
  // The kitchen screen updates itself; the page of a table doesn't.
  if (change.step === "complete" && change.refreshPage) refresh();
  return result;
}

/** Takes back a wrong tap. The API refuses if the order has moved on since. */
export async function undoStepAction(orderId: string, undo: Undo): Promise<OrderStepResult> {
  return send(await tokenOrSignIn(), orderId, "undo", undo);
}

/** Shows a message on the customer's order page. Safe to repeat with the same key. */
export async function messageCustomerAction(orderId: string, input: NewMessage): Promise<OrderStepResult> {
  return send(await tokenOrSignIn(), orderId, "kitchen-messages", { text: input?.text, key: input?.key });
}

/** Answers a customer who asked to cancel: yes cancels the order and gives the money back, no lets it go on (ADR 0041). */
export async function answerCancelAction(orderId: string, yes: boolean): Promise<OrderStepResult> {
  const token = await tokenOrSignIn();
  return yes ? send(token, orderId, "cancel", { reason: "customer_asked" }) : send(token, orderId, "cancel-request/decline");
}

/** Gives an order another time: so many minutes after what the customer was told first, 0 = back to that. Safe to repeat. */
export async function delayOrderAction(orderId: string, minutes: number): Promise<OrderStepResult> {
  return send(await tokenOrSignIn(), orderId, "delay", { minutes }, "PUT");
}

async function send(token: string, orderId: string, path: string, body?: object, method: "POST" | "PUT" = "POST"): Promise<OrderStepResult> {
  const result = await apiRequest<KitchenOrder>(`/v1/orders/${encodeURIComponent(orderId)}/${path}`, { method, token, body });
  if (result.ok) return { ok: true, order: result.data };
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Try again: repeating a step is safe." : result.message, refused: result.status === 409 };
}

/** Who accepts new orders in a kitchen: the system (`on`) or its staff. Admins and that kitchen's own staff may (the API checks). */
export async function setAutoAcceptAction(locationId: string, on: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
  const token = await tokenOrSignIn();
  const result = await apiRequest(`/v1/locations/${encodeURIComponent(locationId)}/auto-accept`, { method: "PUT", token, body: { on } });
  if (result.ok) {
    refresh();
    return { ok: true };
  }
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Nothing was changed. Try again." : result.message };
}

/** Stops new online orders for a while (`minutes` null = until switched on), or takes them again. Same people as above. */
export async function setOnlineOrdersAction(locationId: string, change: { on: true } | { on: false; minutes: number | null }): Promise<{ ok: true; off: OrdersOff | null } | { ok: false; message: string }> {
  const token = await tokenOrSignIn();
  const body = change.on ? { on: true } : { on: false, minutes: change.minutes };
  const result = await apiRequest<{ ordersOff: OrdersOff | null }>(`/v1/locations/${encodeURIComponent(locationId)}/online-orders`, { method: "PUT", token, body });
  if (result.ok) {
    updateTag(STOREFRONT_TAG); // customers see it at once
    refresh();
    return { ok: true, off: result.data.ordersOff };
  }
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Nothing was changed. Try again." : result.message };
}

/** New orders take so many minutes longer for the next hour; 0 = no longer. Same people as above. */
export async function setExtraTimeAction(locationId: string, minutes: number): Promise<{ ok: true; wait: KitchenWait } | { ok: false; message: string }> {
  const token = await tokenOrSignIn();
  const result = await apiRequest<{ wait: KitchenWait }>(`/v1/locations/${encodeURIComponent(locationId)}/extra-time`, { method: "PUT", token, body: { minutes } });
  if (result.ok) return { ok: true, wait: result.data.wait };
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Nothing was changed. Try again." : result.message };
}

/** Cancels an order and refunds it. Sent again, it only retries a refund that failed. */
export async function cancelOrderAction(orderId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = { reason: text(formData, "reason") };
  const body = { ...values, moneyReturned: formData.get("moneyReturned") === "yes" };
  const result = await apiRequest<OrderDetail>(`/v1/orders/${encodeURIComponent(orderId)}/cancel`, { method: "POST", token, body });
  if (!result.ok) {
    const state = failedState(result, values, prev);
    // The order moved on, or the connection dropped: show how it stands now.
    if (!state.fieldErrors?.reason) refresh();
    return state;
  }
  refresh();
  // Money taken at the till is given back by hand, so nothing went wrong when it is still open.
  return result.data.cancellation?.refunded === false && result.data.paymentMethod === "online"
    ? { status: "error", message: "The refund hasn’t gone through yet. Try again in a moment.", attempt: prev.attempt + 1 }
    : { status: "saved", attempt: prev.attempt + 1 };
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

export async function addStationAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const values = { name: text(formData, "name") };
  const result = await apiRequest(`/v1/locations/${encodeURIComponent(locationId)}/stations`, { method: "POST", token, body: values });
  if (!result.ok) return stationFailure(failedState(result, values, prev));
  refresh();
  return { status: "saved", message: `Station “${values.name}” added.`, attempt: prev.attempt + 1 };
}

/** Saves a station's name, or switches it on or off with the `active` button. */
export async function updateStationAction(stationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const active = formData.get("active");
  const values = { name: text(formData, "name") };
  const result = await apiRequest(`/v1/stations/${encodeURIComponent(stationId)}`, {
    method: "PATCH",
    token,
    body: active === null ? values : { isActive: active === "on" },
  });
  if (!result.ok) return stationFailure(failedState(result, values, prev));
  refresh();
  return { status: "saved", message: "Saved.", attempt: prev.attempt + 1 };
}

/** Which station cooks each category: one select per category, empty = none. */
export async function saveStationRoutesAction(locationId: string, prev: FormState, formData: FormData): Promise<FormState> {
  const token = await tokenOrSignIn();
  const routes = [...formData.entries()]
    .filter(([name, stationId]) => name.startsWith("category-") && stationId !== "")
    .map(([name, stationId]) => ({ categoryId: name.slice("category-".length), stationId: String(stationId) }));
  const result = await apiRequest(`/v1/locations/${encodeURIComponent(locationId)}/station-routes`, { method: "PUT", token, body: { routes } });
  if (!result.ok) return failedState(result, {}, prev);
  refresh();
  return { status: "saved", message: "Saved. New orders use this.", attempt: prev.attempt + 1 };
}

/** The shared helper files an "already used" answer under `slug`; stations only have a name. */
function stationFailure(state: FormState): FormState {
  const { slug, ...rest } = state.fieldErrors ?? {};
  return slug ? { ...state, fieldErrors: { ...rest, name: slug } } : state;
}
