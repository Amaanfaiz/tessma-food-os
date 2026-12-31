import { describe, expect, it } from "vitest";
import type { StorefrontMenu, StorefrontProduct } from "./storefront-types";
import { likelyCash, priceNow } from "./till";

const dish = (over: Partial<StorefrontProduct> = {}): StorefrontProduct => ({
  id: "p1",
  name: "Burger",
  description: "",
  pricePence: 600,
  allergens: [], diets: [], spice: [], picture: null, photo: null,
  isAvailable: true,
  optionGroups: [{ id: "g", name: "Size", minSelect: 1, maxSelect: 1, options: [{ id: "large", name: "Large", priceDeltaPence: 150, allergens: [] }] }],
  ...over,
});
const menus = (product: StorefrontProduct): StorefrontMenu[] => [
  { brand: { slug: "b", name: "B", description: "", primaryColor: "#000000", picture: null, photo: null }, categories: [{ id: "c", name: "Food", products: [product] }] },
];

describe("till", () => {
  it("prices a line from the menu as it is now", () => {
    const line = { productId: "p1", optionIds: ["large"] };
    expect(priceNow(menus(dish()), line)).toBe(750);
    expect(priceNow(menus(dish({ pricePence: 700 })), line)).toBe(850);
    expect(priceNow(menus(dish({ isAvailable: false })), line)).toBeNull();
    expect(priceNow(menus(dish()), { productId: "p1", optionIds: ["gone"] })).toBeNull();
    expect(priceNow(menus(dish()), { productId: "gone", optionIds: [] })).toBeNull();
  });

  it("suggests the notes a customer is likely to hand over", () => {
    expect(likelyCash(1240)).toEqual([1500, 2000, 5000]);
    expect(likelyCash(2000)).toEqual([5000]);
    expect(likelyCash(6100)).toEqual([6500, 7000, 8000, 10000]);
  });
});
