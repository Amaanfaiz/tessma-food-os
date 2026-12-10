// @vitest-environment node
import { describe, expect, it } from "vitest";
import { addItem, estimateTotal, itemCount, itemKey, parseBasket, setQuantity, type BasketItem } from "./basket";

const item = (over: Partial<BasketItem> = {}): BasketItem => ({
  productId: "p1",
  optionIds: [],
  quantity: 1,
  name: "Smash",
  optionNames: [],
  brandSlug: "bunmob",
  brandName: "BUNMOB",
  brandColor: "#b3261e",
  estimatePence: 895,
  ...over,
});

describe("basket", () => {
  it("merges the same dish with the same options, keeps different options apart", () => {
    let items = addItem([], item()).items;
    items = addItem(items, item({ quantity: 2 })).items;
    items = addItem(items, item({ optionIds: ["bacon"], estimatePence: 1045 })).items;
    expect(items.map((i) => [itemKey(i), i.quantity])).toEqual([
      ["p1|", 3],
      ["p1|bacon", 1],
    ]);
    expect(itemCount(items)).toBe(4);
    expect(estimateTotal(items)).toBe(895 * 3 + 1045);
  });

  it("caps quantity at 20 and lines at 50", () => {
    expect(addItem([item({ quantity: 19 })], item({ quantity: 5 })).items[0].quantity).toBe(20);
    const full = Array.from({ length: 50 }, (_, n) => item({ productId: `p${n}` }));
    expect(addItem(full, item({ productId: "new" }))).toEqual({ items: full, added: false });
  });

  it("setQuantity changes, caps and removes at 0", () => {
    const items = [item(), item({ productId: "p2" })];
    expect(setQuantity(items, "p1|", 7)[0].quantity).toBe(7);
    expect(setQuantity(items, "p1|", 99)[0].quantity).toBe(20);
    expect(setQuantity(items, "p1|", 0).map(itemKey)).toEqual(["p2|"]);
  });

  it("parseBasket keeps only well-formed lines and survives junk", () => {
    expect(parseBasket(null)).toEqual([]);
    expect(parseBasket("not json")).toEqual([]);
    expect(parseBasket('{"a":1}')).toEqual([]);
    const good = item();
    const raw = JSON.stringify([good, { ...good, quantity: 0 }, { ...good, quantity: 1.5 }, { ...good, estimatePence: "8.95" }, null]);
    expect(parseBasket(raw)).toEqual([good]);
  });
});
