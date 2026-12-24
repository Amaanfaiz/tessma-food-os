import { AllergenList } from "@/components/ui/AllergenList";
import { Card } from "@/components/ui/Card";
import { PictureTile } from "@/components/ui/FoodPicture";
import { Price } from "@/components/ui/Price";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import { AddToBasket } from "./AddToBasket";

/** One dish. Sold-out dishes stay listed (the menu doesn't jump around) but are clearly marked. */
export function ProductCard({ product, brand, locationSlug }: { product: StorefrontProduct; brand: StorefrontBrand; locationSlug: string }) {
  return (
    <Card className="flex h-full items-center gap-3 p-3 sm:gap-4 sm:p-4">
      <PictureTile picture={product.picture} faded={!product.isAvailable} className="size-20 sm:size-24" />
      <div className="flex min-w-0 flex-1 flex-col gap-1 self-stretch">
        <h3 className="text-lg/snug font-semibold text-ink">{product.name}</h3>
        {product.description && <p className="text-sm text-pretty text-ink-muted">{product.description}</p>}
        <AllergenList allergens={product.allergens} />
        <div className="mt-auto flex min-h-12 items-end justify-between gap-3 pt-1">
          <Price pence={product.pricePence} className="self-center" />
          {product.isAvailable ? (
            <AddToBasket locationSlug={locationSlug} brand={brand} product={product} />
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-full bg-danger-50 px-4 font-semibold text-danger-700">Sold out</span>
          )}
        </div>
      </div>
    </Card>
  );
}
