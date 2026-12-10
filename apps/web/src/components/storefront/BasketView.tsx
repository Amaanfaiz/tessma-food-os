"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { priceBasketAction, type PriceResult } from "@/app/order/actions";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { itemKey, setQuantity, type BasketItem } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import type { PricedLine } from "@/lib/storefront-types";

/**
 * The basket, priced by the server every time it changes. Lines the server can't sell (sold out,
 * changed options) are shown with the reason and must be removed before checkout.
 */
export function BasketView({ locationSlug, locationName }: { locationSlug: string; locationName: string }) {
  const [items, updateBasket] = useBasket(locationSlug);
  const [priced, setPriced] = useState<{ forItems: BasketItem[]; result: PriceResult } | null>(null);
  const [pending, startTransition] = useTransition();
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (items.length === 0) return;
    const request = ++latest.current;
    startTransition(async () => {
      const result = await priceBasketAction(
        locationSlug,
        items.map(({ productId, optionIds, quantity }) => ({ productId, optionIds, quantity })),
      );
      if (request === latest.current) setPriced({ forItems: items, result }); // ignore out-of-date answers
    });
  }, [items, locationSlug, attempt]);

  const back = (
    <Link href={`/order/${locationSlug}`} className="inline-flex min-h-11 items-center self-start text-primary-700 underline">
      Back to {locationName}
    </Link>
  );

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <h1 className="text-3xl font-bold text-ink">Your basket</h1>
        <EmptyState title="Your basket is empty">Add dishes from any brand at this kitchen. They’re cooked and collected together.</EmptyState>
      </div>
    );
  }

  const current = priced?.forItems === items ? priced.result : null;
  const lines: (PricedLine | undefined)[] = current?.ok ? current.basket.lines : [];
  const brands = [...new Map(items.map((i) => [i.brandSlug, i])).values()];

  return (
    <div className="flex flex-col gap-6">
      {back}
      <h1 className="text-3xl font-bold text-ink">Your basket</h1>
      <p role="status" className="text-sm text-ink-muted">
        {pending ? "Checking prices…" : ""}
      </p>

      {brands.map((b) => (
        <BrandTheme key={b.brandSlug} color={b.brandColor}>
          <section aria-labelledby={`basket-${b.brandSlug}`} className="flex flex-col gap-3 border-l-4 border-accent pl-3">
            <h2 id={`basket-${b.brandSlug}`} className="text-xl font-bold text-ink">
              {b.brandName}
            </h2>
            <ul className="flex flex-col gap-4">
              {items.map((item, index) => {
                if (item.brandSlug !== b.brandSlug) return null;
                const line = lines[index];
                const key = itemKey(item);
                return (
                  <li key={key} className="flex flex-col gap-2">
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink">{item.name}</p>
                        {item.optionNames.length > 0 && <p className="text-sm text-ink-muted">{item.optionNames.join(", ")}</p>}
                      </div>
                      {line && !line.problem ? <Price pence={line.lineTotalPence} /> : <span className="text-ink-muted">–</span>}
                    </div>
                    {line?.problem && (
                      <p className="rounded-md bg-danger-50 px-3 py-2 text-sm font-medium text-danger-700">{line.problem.message}</p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <QuantityStepper
                        value={item.quantity}
                        label={item.name}
                        onChange={(q) => updateBasket((all) => setQuantity(all, key, q))}
                      />
                      <Button variant="ghost" onClick={() => updateBasket((all) => setQuantity(all, key, 0))}>
                        Remove<span className="sr-only"> {item.name}</span>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </BrandTheme>
      ))}

      {current === null ? (
        <LoadingState label="Checking prices…" rows={1} />
      ) : !current.ok ? (
        <div className="flex flex-col gap-3">
          <ErrorState title={current.message}>Your basket is saved on this device.</ErrorState>
          <div>
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex justify-between text-lg">
            <span className="font-semibold text-ink">Total</span>
            <Price pence={current.basket.subtotalPence} />
          </div>
          <p className="text-sm text-ink-muted">
            Includes VAT of <Price pence={current.basket.vatPence} className="font-normal" />. Collection only.
          </p>
          {!current.basket.canCheckout && (
            <p className="text-sm font-medium text-danger-700">Remove the items marked above to continue.</p>
          )}
          <Button size="lg" fullWidth disabled aria-describedby="checkout-note">
            Go to checkout
          </Button>
          <p id="checkout-note" className="text-sm text-ink-muted">
            Checkout opens in the next update.
          </p>
        </div>
      )}
    </div>
  );
}
