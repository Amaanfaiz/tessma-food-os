import type { StorefrontMenu, StorefrontProduct } from "./storefront-types";

/** Small dishes to offer with another one ("Goes well with"). */
export type Suggestion = Pick<StorefrontProduct, "id" | "name" | "pricePence" | "allergens" | "photo" | "picture">;

const MOST = 8;

/**
 * What goes with this dish: from the brand's other menu sections, one of each section in turn. Only dishes that can be
 * ordered now without choosing anything first, and that cost at most two thirds of this one, so a side is never another main.
 */
export function suggestionsFor(categories: StorefrontMenu["categories"], dish: Pick<StorefrontProduct, "id" | "pricePence">): Suggestion[] {
  const sections = categories
    .filter((c) => !c.products.some((p) => p.id === dish.id))
    .map((c) => c.products.filter((p) => p.isAvailable && p.optionGroups.every((g) => g.minSelect === 0) && p.pricePence * 3 <= dish.pricePence * 2));
  const longest = Math.max(0, ...sections.map((s) => s.length));
  return Array.from({ length: longest }, (_, i) => sections.flatMap((s) => s[i] ?? []))
    .flat()
    .slice(0, MOST)
    .map(({ id, name, pricePence, allergens, photo, picture }) => ({ id, name, pricePence, allergens, photo, picture }));
}
