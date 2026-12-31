"use server";

import { apiRequest } from "@/lib/api";
import { orderRequest, rememberOrder } from "@/lib/customer-order";
import { getCustomerToken } from "@/lib/customer-session";
import type { Message, NewMessage } from "@/lib/messages";
import { TENANT } from "@/lib/storefront";
import type { BasketLineInput, CustomerOrder, DeliveryAnswer, PricedBasket } from "@/lib/storefront-types";

export type PriceResult = { ok: true; basket: PricedBasket } | { ok: false; message: string };

/**
 * Asks the API for the real price of a basket. Server actions are public endpoints: the input is
 * untrusted and passed on only in the shape the API expects, which validates it fully.
 */
export async function priceBasketAction(locationSlug: string, lines: BasketLineInput[], discountCode?: string, usePoints = false, postcode = ""): Promise<PriceResult> {
  if (typeof locationSlug !== "string" || !/^[a-z0-9-]{1,60}$/.test(locationSlug) || !Array.isArray(lines)) {
    return { ok: false, message: "This basket can’t be priced." };
  }
  const body = {
    lines: lines.map((l) => ({ productId: l?.productId, optionIds: l?.optionIds, quantity: l?.quantity })),
    discountCode: discountCode || undefined,
    usePoints,
    delivery: postcode ? { postcode } : undefined,
  };
  const result = await apiRequest<PricedBasket>(`/v1/storefront/${TENANT()}/locations/${locationSlug}/basket`, {
    method: "POST",
    token: await getCustomerToken(), // their points and offers
    body,
  });
  if (result.ok) return { ok: true, basket: result.data };
  if (result.status === 400) return { ok: false, message: "Something in your basket isn’t valid any more. Remove it and add it again." };
  return { ok: false, message: "We couldn’t check prices just now." };
}

export type CheckoutInput = {
  idempotencyKey: string;
  name: string;
  phone: string;
  collectionAt: string;
  paymentToken: string;
  expectedTotalPence: number;
  lines: BasketLineInput[];
  discountCode?: string;
  usePoints?: boolean;
  /** Left out = collected. */
  delivery?: { line1: string; line2: string; city: string; postcode: string; driverNote: string };
  /** Left out = none. Empty = there is one, but it isn't written yet: the API asks for it. */
  allergies?: string;
  cutlerySets?: number;
  napkins?: boolean;
};
export type CheckoutResult =
  /** `bankSecret`: the customer's bank wants them to approve it. Send the same order again after that. */
  | { ok: true; orderId: string; bankSecret?: string }
  | { ok: false; code: string; message: string; fieldErrors: Record<string, string>; orderId?: string };

/** Places and pays for an order. Safe to repeat with the same key (ADR 0005); the API checks everything. */
export async function placeOrderAction(locationSlug: string, input: CheckoutInput): Promise<CheckoutResult> {
  if (typeof locationSlug !== "string" || !/^[a-z0-9-]{1,60}$/.test(locationSlug) || typeof input !== "object" || input === null) {
    return { ok: false, code: "validation_failed", message: "This order can’t be placed.", fieldErrors: {} };
  }
  const { idempotencyKey, name, phone, collectionAt, paymentToken, expectedTotalPence, lines, discountCode, usePoints, delivery, allergies, cutlerySets, napkins } = input;
  const result = await apiRequest<CustomerOrder & { bankCheck?: { clientSecret: string } }>(`/v1/storefront/${TENANT()}/locations/${locationSlug}/orders`, {
    method: "POST",
    timeoutMs: 30_000, // the payment company is asked too
    token: await getCustomerToken(), // keeps the order with their account
    body: { idempotencyKey, customer: { name, phone }, collectionAt, paymentToken, expectedTotalPence, lines, discountCode: discountCode || undefined, usePoints, delivery, allergies, cutlerySets, napkins },
  });
  if (result.ok) await rememberOrder(result.data.id, idempotencyKey); // so that this browser may cancel it
  if (result.ok) return { ok: true, orderId: result.data.id, bankSecret: result.data.bankCheck?.clientSecret };

  const fieldErrors: Record<string, string> = {};
  for (const { path, message } of result.details) fieldErrors[path.split(".").pop() ?? path] ??= message;
  const { orderId, ...fields } = fieldErrors;
  if (orderId) await rememberOrder(orderId, idempotencyKey); // it did go through, and it is theirs
  const message =
    result.code === "validation_failed"
      ? "Check the highlighted fields."
      : result.status === 0 || result.status >= 500
        ? "We couldn’t confirm your order. Try again: you won’t be charged twice."
        : result.message;
  return { ok: false, code: result.code, message, fieldErrors: fields, orderId };
}

export type FeedbackResult = { ok: true } | { ok: false; message: string; fieldErrors: Record<string, string> };

/** Rates a collected order. Safe to repeat: the API keeps one rating per order. */
export async function sendFeedbackAction(orderId: string, input: { rating: number; comment: string }): Promise<FeedbackResult> {
  const body = { rating: input?.rating, comment: input?.comment };
  const result = await apiRequest(`/v1/storefront/${TENANT()}/orders/${encodeURIComponent(String(orderId))}/feedback`, { method: "POST", body });
  if (result.ok) return { ok: true };
  const fieldErrors = Object.fromEntries(result.details.map(({ path, message }) => [path, message]));
  const message =
    result.code === "validation_failed" ? "Check the highlighted fields." : result.code === "conflict" ? result.message : "We couldn’t send your feedback. Please try again.";
  return { ok: false, message, fieldErrors };
}

export type MessageResult = { ok: true; messages: Message[] } | { ok: false; message: string };

/** Writes to the driver who has the order. Safe to repeat with the same key; the API checks that there is one. */
export async function sendMessageAction(orderId: string, input: NewMessage): Promise<MessageResult> {
  const body = { text: input?.text, key: input?.key };
  const result = await apiRequest<Message[]>(`/v1/storefront/${TENANT()}/orders/${encodeURIComponent(String(orderId))}/messages`, { method: "POST", body });
  if (result.ok) return { ok: true, messages: result.data };
  if (result.code === "conflict") return { ok: false, message: result.message };
  return { ok: false, message: result.details[0]?.message ?? "We couldn’t send your message. Please try again." };
}

export type CancelResult = { ok: true } | { ok: false; message: string; fieldError?: string };

/** Cancels an order that the kitchen hasn't accepted. The API checks that this browser, or this account, placed it (ADR 0041). */
export async function cancelMyOrderAction(orderId: string): Promise<CancelResult> {
  const result = await orderRequest(String(orderId), "/cancel");
  if (result.ok) return { ok: true };
  if (result.code === "already_accepted") return { ok: false, message: "The kitchen has just accepted your order, so it isn’t cancelled. You can still ask them." };
  return { ok: false, message: result.status === 409 || result.status === 403 ? result.message : "We couldn’t cancel your order. Try again: it is safe to repeat." };
}

/** Asks the kitchen to cancel an order it has accepted. Safe to repeat. */
export async function askToCancelAction(orderId: string, reason: string): Promise<CancelResult> {
  const result = await orderRequest(String(orderId), "/cancel-request", { reason: String(reason ?? "") });
  if (result.ok) return { ok: true };
  return { ok: false, message: result.status === 409 || result.status === 403 ? result.message : "We couldn’t ask the kitchen. Please try again.", fieldError: result.details.find((d) => d.path === "reason")?.message };
}

export type DeliveryResult = { ok: true; answer: DeliveryAnswer } | { ok: false; message: string; fieldError?: string };

/** Does this kitchen deliver to a postcode? The postcode isn't kept, and never goes into an address. */
export async function checkDeliveryAction(locationSlug: string, postcode: string): Promise<DeliveryResult> {
  const path = `/v1/storefront/${TENANT()}/locations/${encodeURIComponent(String(locationSlug))}/delivery-check`;
  const result = await apiRequest<DeliveryAnswer>(path, { method: "POST", body: { postcode: String(postcode) } });
  if (result.ok) return { ok: true, answer: result.data };
  const fieldError = result.details.find((d) => d.path === "postcode")?.message;
  return { ok: false, message: "We couldn’t check your postcode just now. Please try again.", fieldError };
}
