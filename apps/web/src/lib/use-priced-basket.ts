"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { priceBasketAction, type PriceResult } from "@/app/order/actions";
import type { BasketItem } from "./basket";
import type { BasketLineInput } from "./storefront-types";

export const toLines = (items: BasketItem[]): BasketLineInput[] =>
  items.map(({ productId, optionIds, quantity }) => ({ productId, optionIds, quantity }));

/** The server's price for these items with this discount code ("" = none), asked again whenever they change. `current` is null until it answers. */
export function usePricedBasket(locationSlug: string, items: BasketItem[], code = "") {
  const [priced, setPriced] = useState<{ forItems: BasketItem[]; forCode: string; result: PriceResult } | null>(null);
  const [pending, startTransition] = useTransition();
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (items.length === 0) return;
    const request = ++latest.current;
    startTransition(async () => {
      const result = await priceBasketAction(locationSlug, toLines(items), code);
      if (request === latest.current) setPriced({ forItems: items, forCode: code, result }); // ignore out-of-date answers
    });
  }, [items, locationSlug, code, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { current: priced?.forItems === items && priced.forCode === code ? priced.result : null, pending, retry };
}
