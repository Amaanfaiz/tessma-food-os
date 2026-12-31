import type { ReactNode } from "react";
import { AllergenList } from "@/components/ui/AllergenList";
import { Card } from "@/components/ui/Card";
import { DietLine } from "@/components/ui/DietLine";
import { DishImage } from "@/components/ui/FoodPhoto";
import { Price } from "@/components/ui/Price";
import { isPhoto } from "@/lib/photos";
import type { StorefrontBrand, StorefrontProduct } from "@/lib/storefront-types";
import type { Suggestion } from "@/lib/suggestions";
import { AddToBasket } from "./AddToBasket";

/** One dish. Sold-out dishes stay listed (the menu doesn't jump around) but are clearly marked. */
export function ProductCard({
  product,
  brand,
  locationSlug,
  suggestions = [],
  children,
}: {
  product: StorefrontProduct;
  brand: StorefrontBrand;
  locationSlug: string;
  suggestions?: Suggestion[];
  /** Something to know about it here, above the price. */
  children?: ReactNode;
}) {
  return (
    <Card className="flex h-full flex-row-reverse gap-3 p-3 sm:gap-4 sm:p-4">
      <DishImage
        photo={product.photo}
        picture={product.picture}
        faded={!product.isAvailable}
        sizes="10rem"
        className={isPhoto(product.photo) ? "min-h-32 w-28 sm:min-h-40 sm:w-40" : "size-24 sm:size-28"}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h3 className="text-lg/snug font-semibold text-ink">{product.name}</h3>
        {product.description && <p className="text-sm text-pretty text-ink-muted">{product.description}</p>}
        <DietLine diets={product.diets} spice={product.spice} />
        <AllergenList allergens={product.allergens} />
        {children}
        <div className="mt-auto flex min-h-12 flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-1">
          <Price pence={product.pricePence} className="self-center" />
          {product.isAvailable ? (
            <AddToBasket locationSlug={locationSlug} brand={brand} product={product} suggestions={suggestions} />
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-full bg-danger-50 px-4 font-semibold text-danger-700">Sold out</span>
          )}
        </div>
      </div>
    </Card>
  );
}
