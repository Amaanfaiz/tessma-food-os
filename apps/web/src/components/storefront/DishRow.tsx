import Link from "next/link";
import { allergenLabel } from "@/lib/allergens";
import { formatPence } from "@/lib/money";
import { isPhoto } from "@/lib/photos";
import { getStorefrontMenu } from "@/lib/storefront";
import type { StorefrontLocation } from "@/lib/storefront-types";
import { DishImage } from "../ui/FoodPhoto";

const MOST = 10;

/** Dishes with a photo that this kitchen can make now, from all its brands in turn. Nothing if there are none, or a menu can't be read. */
export async function DishRow({ location }: { location: StorefrontLocation }) {
  const menus = await Promise.all(location.brands.map((b) => getStorefrontMenu(location.slug, b.slug).catch(() => null)));
  const perBrand = menus.map((m) =>
    m ? m.categories.flatMap((c) => c.products.filter((dish) => dish.isAvailable && isPhoto(dish.photo)).map((dish) => ({ dish, brand: m.brand }))) : [],
  );
  // One of each brand in turn, and no photo twice, so the row shows how much there is to choose from.
  const seen = new Set<string | null>();
  const dishes = Array.from({ length: Math.max(0, ...perBrand.map((b) => b.length)) }, (_, i) => perBrand.flatMap((b) => b[i] ?? []))
    .flat()
    .filter(({ dish }) => !seen.has(dish.photo) && seen.add(dish.photo))
    .slice(0, MOST);
  if (dishes.length === 0) return null;
  return (
    <section aria-labelledby="dishes" className="flex flex-col gap-4">
      <h2 id="dishes" className="text-2xl font-bold text-ink">
        From the menu
      </h2>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pt-1 pb-3">
        {dishes.map(({ dish, brand }) => (
          <li key={dish.id} className="w-44 shrink-0 snap-start sm:w-56">
            <Link href={`/order/${location.slug}/${brand.slug}#dish-${dish.id}`} className="group flex flex-col gap-1 rounded-md">
              <DishImage photo={dish.photo} picture={dish.picture} sizes="14rem" className="mb-1 h-36 w-full sm:h-44" />
              <span className="font-semibold text-ink group-hover:underline">{dish.name}</span>
              <span className="text-sm text-ink">{dish.allergens.length === 0 ? "No allergens declared" : `Contains ${dish.allergens.map(allergenLabel).join(", ")}`}</span>
              <span className="font-semibold text-ink tabular-nums">{formatPence(dish.pricePence)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
