import type { BasketItem } from "./basket";
import { canBeOrdered } from "./options";
import type { StorefrontMenu, StorefrontProduct } from "./storefront-types";

/** GET /v1/locations/:id/till/menu: what customers see, every brand at once. */
export type TillMenu = { location: { id: string; name: string }; menus: StorefrontMenu[] };
export type TillKind = "eat_in" | "takeaway" | "phone";
export type TillPayment = "cash" | "card" | "later";
export type TillOrderInput = {
  idempotencyKey: string;
  kind: TillKind;
  table?: string;
  name?: string;
  phone?: string;
  payment: TillPayment;
  allergies?: string;
  lines: { productId: string; optionIds: string[]; quantity: number; note?: string }[];
  expectedTotalPence: number;
};
export type TillReceipt = { id: string; reference: string; totalPence: number };
export type TillResult =
  | { ok: true; order: TillReceipt }
  /** `orderId`: this order did go through, before it was changed. */
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string>; orderId?: string };

/** The same dish at today's price, or null when it can't be ordered any more. The menu may have changed since it was added. */
export function priceNow(menus: StorefrontMenu[], item: Pick<BasketItem, "productId" | "optionIds">): number | null {
  let product: StorefrontProduct | undefined;
  for (const m of menus) for (const c of m.categories) product ??= c.products.find((p) => p.id === item.productId);
  if (!product || !canBeOrdered(product)) return null;
  let price = product.pricePence;
  for (const id of item.optionIds) {
    const option = product.optionGroups.flatMap((g) => g.options).find((o) => o.id === id);
    if (!option) return null;
    price += option.priceDeltaPence;
  }
  return price;
}

/** Notes a customer is likely to hand over: the next £5, £10, £20 and £50 that cover it. */
export function likelyCash(totalPence: number): number[] {
  return [...new Set([500, 1000, 2000, 5000].map((note) => Math.ceil(totalPence / note) * note))].filter((n) => n > totalPence).sort((a, b) => a - b);
}
