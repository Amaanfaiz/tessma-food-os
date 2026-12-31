// @vitest-environment node
import { describe, expect, it } from "vitest";
import { canBeOrdered, chosenOptions, defaultSelections, selectionErrors, unitPricePence } from "./options";
import type { StorefrontProduct } from "./storefront-types";

const product: StorefrontProduct = {
  id: "p1",
  name: "Smash",
  description: "",
  pricePence: 895,
  allergens: [], diets: [], spice: [], picture: null, photo: null,
  isAvailable: true,
  optionGroups: [
    { id: "size", name: "Size", minSelect: 1, maxSelect: 1, options: [{ id: "reg", name: "Regular", priceDeltaPence: 0, allergens: [] }, { id: "lg", name: "Large", priceDeltaPence: 150, allergens: [] }] },
    { id: "extras", name: "Extras", minSelect: 0, maxSelect: 2, options: [{ id: "bacon", name: "Bacon", priceDeltaPence: 150, allergens: [] }, { id: "egg", name: "Egg", priceDeltaPence: 80, allergens: [] }, { id: "cheese", name: "Cheese", priceDeltaPence: 80, allergens: [] }] },
  ],
};

describe("options", () => {
  it("defaults to the first size, no extras, and is valid", () => {
    const s = defaultSelections(product.optionGroups);
    expect(s).toEqual({ size: ["reg"], extras: [] });
    expect(selectionErrors(product.optionGroups, s)).toEqual({});
    expect(unitPricePence(product, s)).toBe(895);
  });

  it("prices choices and lists them in menu order", () => {
    const s = { size: ["lg"], extras: ["cheese", "bacon"] };
    expect(unitPricePence(product, s)).toBe(895 + 150 + 150 + 80);
    expect(chosenOptions(product.optionGroups, s).map((o) => o.id)).toEqual(["lg", "bacon", "cheese"]);
  });

  it("explains broken limits", () => {
    expect(selectionErrors(product.optionGroups, { size: [], extras: ["bacon", "egg", "cheese"] })).toEqual({
      size: "Choose one.",
      extras: "Choose up to 2.",
    });
  });

  it("can't be ordered when sold out or a required group has no options left", () => {
    expect(canBeOrdered(product)).toBe(true);
    expect(canBeOrdered({ ...product, isAvailable: false })).toBe(false);
    expect(canBeOrdered({ ...product, optionGroups: [{ ...product.optionGroups[0], options: [] }] })).toBe(false);
  });
});
