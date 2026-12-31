"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DishImage } from "@/components/ui/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { Price } from "@/components/ui/Price";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { DiscountLines } from "@/components/ui/DiscountLines";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { itemKey, setNote, setQuantity } from "@/lib/basket";
import { useBasket } from "@/lib/basket-store";
import { CUSTOMER_SIGN_IN_PATH, withNext } from "@/lib/customer";
import { useDiscountCode } from "@/lib/discount-code";
import { BackLink } from "./BackLink";
import { DiscountCode } from "./DiscountCode";
import { DishNote } from "./DishNote";
import { EmptyCard } from "./EmptyCard";
import { PointsNote } from "./PointsNote";
import type { PricedLine } from "@/lib/storefront-types";
import { takenOff } from "@/lib/loyalty";
import { usePricedBasket } from "@/lib/use-priced-basket";

/**
 * The basket, priced by the server every time it changes. Lines the server can't sell (sold out,
 * changed options) are shown with the reason and must be removed before checkout.
 */
export function BasketView({ locationSlug, locationName, delivers = false, offNote }: { locationSlug: string; locationName: string; delivers?: boolean; /** Instead of the checkout, while the kitchen takes no orders. */ offNote?: ReactNode }) {
  const [items, updateBasket] = useBasket(locationSlug);
  const [code, setCode] = useDiscountCode(locationSlug);
  const { current, pending, retry } = usePricedBasket(locationSlug, items, code);

  const header = (
    <header>
      <BackLink href={`/order/${locationSlug}`}>{locationName}</BackLink>
      <h1 className="mt-2 text-3xl font-bold text-ink">Your basket</h1>
    </header>
  );

  if (items.length === 0) {
    return (
      <div className="flex max-w-xl flex-col gap-6">
        {header}
        <EmptyCard icon="bag" title="Your basket is empty">
          Add dishes from any brand at this kitchen. They’re cooked together.
        </EmptyCard>
      </div>
    );
  }

  const lines: (PricedLine | undefined)[] = current?.ok ? current.basket.lines : [];
  const brands = [...new Map(items.map((i) => [i.brandSlug, i])).values()];

  return (
    <div className="flex max-w-xl flex-col gap-6">
      {header}
      <p role="status" className="sr-only">
        {pending ? "Checking prices…" : ""}
      </p>

      {brands.map((b) => (
        <BrandTheme key={b.brandSlug} color={b.brandColor}>
          <section aria-labelledby={`basket-${b.brandSlug}`} className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
            <h2 id={`basket-${b.brandSlug}`} className="bg-accent px-4 py-2 text-lg font-semibold text-on-accent">
              {b.brandName}
            </h2>
            <ul className="divide-y divide-border">
              {items.map((item, index) => {
                if (item.brandSlug !== b.brandSlug) return null;
                const line = lines[index];
                const key = itemKey(item);
                return (
                  <li key={key} className="flex flex-col gap-3 p-4">
                    <div className="flex gap-3">
                      <DishImage photo={item.photo ?? null} picture={item.picture ?? null} sizes="5rem" className="size-20" />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-lg font-semibold text-ink">{item.name}</h3>
                        {item.optionNames.length > 0 && <p className="text-sm text-ink-muted">{item.optionNames.join(", ")}</p>}
                      </div>
                      {line && !line.problem ? <Price pence={line.lineTotalPence} /> : <span className="text-ink-muted">–</span>}
                    </div>
                    {line?.problem && (
                      <p className="flex gap-1.5 rounded-md bg-danger-50 px-4 py-2 text-sm font-medium text-danger-700">
                        <Icon name="alert" className="mt-0.5 size-4" />
                        {line.problem.message} Remove it to continue.
                      </p>
                    )}
                    <DishNote dish={item.name} note={item.note} onSave={(note) => updateBasket((all) => setNote(all, key, note))} />
                    <div className="flex items-center justify-between gap-2">
                      <QuantityStepper
                        value={item.quantity}
                        label={item.name}
                        onChange={(q) => updateBasket((all) => setQuantity(all, key, q))}
                      />
                      <Button variant="remove" onClick={() => updateBasket((all) => setQuantity(all, key, 0))}>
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

      <DiscountCode code={code} signInHref={withNext(CUSTOMER_SIGN_IN_PATH, `/order/${locationSlug}/basket`)} discount={current?.ok ? current.basket.discount : undefined} onChange={setCode} />

      {current === null ? (
        <LoadingState label="Checking prices…" rows={1} />
      ) : !current.ok ? (
        <div className="flex flex-col gap-3">
          <ErrorState icon title={current.message}>Your basket is saved on this device.</ErrorState>
          <div>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        </div>
      ) : (
        <Card className="flex flex-col gap-2">
          <DiscountLines subtotalPence={current.basket.subtotalPence} taken={takenOff(current.basket)} />
          <p className="flex justify-between gap-3 font-heading text-2xl font-bold text-ink">
            Total <Price pence={current.basket.totalPence} weight="bold" />
          </p>
          <p className="text-sm text-ink-muted">
            Includes VAT of <Price pence={current.basket.vatPence} weight="normal" />. {delivers ? "Collect it, or choose delivery at the checkout." : "Collection only."}
          </p>
          <PointsNote basket={current.basket} />
          {current.basket.canCheckout && offNote ? (
            <div className="mt-2">{offNote}</div>
          ) : current.basket.canCheckout ? (
            <Link href={`/order/${locationSlug}/checkout`} className={`mt-2 ${buttonClass({ size: "lg", fullWidth: true })}`}>
              Go to checkout
            </Link>
          ) : (
            <p role="alert" className="mt-1 rounded-md bg-danger-50 px-4 py-2 text-danger-700">
              Remove the items marked above to continue.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
