import { AllergenList } from "@/components/ui/AllergenList";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Price } from "@/components/ui/Price";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import { AddToBasket } from "./AddToBasket";

/** One dish. Sold-out dishes stay listed (the menu doesn't jump around) but are clearly marked. */
export function ProductCard({ product, brand, locationSlug }: { product: StorefrontProduct; brand: StorefrontBrand; locationSlug: string }) {
  return (
    <Card className="flex h-full flex-col gap-1.5">
      <h3 className="text-lg font-semibold text-ink">{product.name}</h3>
      {product.description && <p className="text-sm text-pretty text-ink-muted">{product.description}</p>}
      <AllergenList allergens={product.allergens} />
      <div className="mt-auto flex min-h-13 items-end justify-between gap-3 pt-2">
        <Price pence={product.pricePence} className={product.isAvailable ? "self-center" : "self-center text-ink-muted"} />
        {product.isAvailable ? (
          <AddToBasket locationSlug={locationSlug} brand={brand} product={product} />
        ) : (
          <span className="self-center">
            <Badge tone="danger">Sold out</Badge>
          </span>
        )}
      </div>
    </Card>
  );
}
