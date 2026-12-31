// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { StorefrontProduct } from "./storefront-types";
import { suggestionsFor } from "./suggestions";

const dish = (id: string, pricePence: number, over: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id, name: id, description: "", pricePence, allergens: [], diets: [], spice: [], picture: null, photo: null, isAvailable: true, optionGroups: [], ...over,
});
const group = { id: "g", name: "Size", minSelect: 1, maxSelect: 1, options: [] };
const biryani = dish("biryani", 1000, { optionGroups: [group] });
const ids = (categories: StorefrontProduct[][], main = biryani) => suggestionsFor(categories.map((products, i) => ({ id: `${i}`, name: `${i}`, products })), main).map((s) => s.id);

describe("suggestionsFor", () => {
  it("takes one of each other section in turn", () => {
    expect(ids([[biryani, dish("other-biryani", 500)], [dish("naan", 300), dish("raita", 250)], [dish("cola", 150)]])).toEqual(["naan", "cola", "raita"]);
  });

  it("leaves out what is sold out, needs a choice, or costs nearly as much", () => {
    expect(ids([[biryani], [dish("gone", 300, { isAvailable: false }), dish("choose", 300, { optionGroups: [group] }), dish("curry", 667), dish("side", 666), dish("fries", 300, { optionGroups: [{ ...group, minSelect: 0 }] })]])).toEqual(["side", "fries"]);
  });

  it("offers nothing when there is nothing else, and never a long list", () => {
    expect(ids([[biryani]])).toEqual([]);
    expect(ids([[biryani], Array.from({ length: 20 }, (_, i) => dish(`${i}`, 100))])).toHaveLength(8);
  });
});
