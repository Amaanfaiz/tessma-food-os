// @vitest-environment node
import { describe, expect, it } from "vitest";
import { addItem, estimateTotal, itemCount, itemKey, mentionsAllergy, parseBasket, setNote, setQuantity, tidyNote, type BasketItem } from "./basket";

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

  it("another note is another line; the same note joins them again", () => {
    let items = addItem([item({ quantity: 2 })], item({ note: "no onions" })).items;
    expect(items.map((i) => [i.note, i.quantity])).toEqual([[undefined, 2], ["no onions", 1]]);
    items = setNote(items, itemKey(items[1]), "  less \n spicy ");
    expect(items[1].note).toBe("less spicy");
    items = setNote(items, itemKey(items[1]), " ");
    expect(items.map((i) => [i.note, i.quantity])).toEqual([[undefined, 3]]);
    const many = [item({ quantity: 15 }), item({ quantity: 15, note: "hot" })];
    expect(setNote(many, itemKey(many[1]), "")).toBe(many); // 30 don't fit in one line
  });

  it("keeps notes from storage, but not ones that can't be right", () => {
    const stored = [item({ note: "no onions" }), item({ note: "x".repeat(141) }), { ...item(), note: 5 }];
    expect(parseBasket(JSON.stringify(stored)).map((i) => i.note)).toEqual(["no onions"]);
    expect(tidyNote("x".repeat(200))).toHaveLength(140);
  });

  it("notices an allergy in a note", () => {
    expect(["Nut ALLERGY!", "I'm coeliac", "allergic to milk"].every(mentionsAllergy)).toBe(true);
    expect([undefined, "", "no onions"].some(mentionsAllergy)).toBe(false);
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
