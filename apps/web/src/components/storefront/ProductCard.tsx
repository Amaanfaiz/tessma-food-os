import { AllergenList } from "@/components/ui/AllergenList";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Price } from "@/components/ui/Price";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import { AddToBasket } from "./AddToBasket";
import { choiceRule } from "@/lib/storefront-text";
import { formatPriceDelta } from "@/lib/money";

/** One dish. Sold-out dishes stay listed (the menu doesn't jump around) but are clearly marked. */
export function ProductCard({ product, brand, locationSlug }: { product: StorefrontProduct; brand: StorefrontBrand; locationSlug: string }) {
  return (
    <Card className="flex h-full flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold text-ink">{product.name}</h3>
        {!product.isAvailable && <Badge tone="danger">Sold out</Badge>}
      </div>
      {product.description && <p className="text-ink-muted">{product.description}</p>}
      <AllergenList allergens={product.allergens} />
      {product.optionGroups.length > 0 && (
        <details className="text-sm text-ink">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Options</summary>
          <ul className="flex flex-col gap-2 pt-1">
            {product.optionGroups.map((g) => (
              <li key={g.id}>
                <p>
                  <span className="font-semibold">{g.name}</span>{" "}
                  <span className="text-ink-muted">({choiceRule(g.minSelect, g.maxSelect)})</span>
                </p>
                <p className="text-ink-muted">
                  {g.options.length === 0
                    ? "None available right now"
                    : g.options.map((o) => [o.name, formatPriceDelta(o.priceDeltaPence)].filter(Boolean).join(" ")).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-2">
        <Price pence={product.pricePence} className="text-lg" />
        {product.isAvailable ? (
          <AddToBasket locationSlug={locationSlug} brand={brand} product={product} />
        ) : (
          <span className="text-ink-muted">Sold out</span>
        )}
      </div>
    </Card>
  );
}
