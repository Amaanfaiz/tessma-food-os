"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { priceBasketAction, type PriceResult } from "@/app/order/actions";
import type { BasketItem } from "./basket";
import type { BasketLineInput } from "./storefront-types";

export const toLines = (items: BasketItem[]): BasketLineInput[] =>
  items.map(({ productId, optionIds, quantity }) => ({ productId, optionIds, quantity }));

/**
 * The server's price for these items with this discount code ("" = none), and with the customer's points if
 * they want. Asked again whenever one changes. `current` is null until it answers; `last` is the answer before.
 */
export function usePricedBasket(locationSlug: string, items: BasketItem[], code = "", usePoints = false) {
  const [priced, setPriced] = useState<{ forItems: BasketItem[]; forCode: string; forPoints: boolean; result: PriceResult } | null>(null);
  const [pending, startTransition] = useTransition();
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (items.length === 0) return;
    const request = ++latest.current;
    startTransition(async () => {
      const result = await priceBasketAction(locationSlug, toLines(items), code, usePoints);
      if (request === latest.current) setPriced({ forItems: items, forCode: code, forPoints: usePoints, result }); // ignore out-of-date answers
    });
  }, [items, locationSlug, code, usePoints, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const isCurrent = priced?.forItems === items && priced.forCode === code && priced.forPoints === usePoints;
  return { current: isCurrent ? priced.result : null, last: priced?.result ?? null, pending, retry };
}
