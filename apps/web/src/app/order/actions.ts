"use server";

import { apiRequest } from "@/lib/api";
import { TENANT } from "@/lib/storefront";
import type { BasketLineInput, PricedBasket } from "@/lib/storefront-types";

export type PriceResult = { ok: true; basket: PricedBasket } | { ok: false; message: string };

/**
 * Asks the API for the real price of a basket. Server actions are public endpoints: the input is
 * untrusted and passed on only in the shape the API expects, which validates it fully.
 */
export async function priceBasketAction(locationSlug: string, lines: BasketLineInput[]): Promise<PriceResult> {
  if (typeof locationSlug !== "string" || !/^[a-z0-9-]{1,60}$/.test(locationSlug) || !Array.isArray(lines)) {
    return { ok: false, message: "This basket can’t be priced." };
  }
  const body = {
    lines: lines.map((l) => ({ productId: l?.productId, optionIds: l?.optionIds, quantity: l?.quantity })),
  };
  const result = await apiRequest<PricedBasket>(`/v1/storefront/${TENANT()}/locations/${locationSlug}/basket`, {
    method: "POST",
    body,
  });
  if (result.ok) return { ok: true, basket: result.data };
  if (result.status === 400) return { ok: false, message: "Something in your basket isn’t valid any more. Remove it and add it again." };
  return { ok: false, message: "We couldn’t check prices just now." };
}
