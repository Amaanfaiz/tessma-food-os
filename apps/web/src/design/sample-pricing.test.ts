// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SAMPLE_BRANDS } from "./sample-menu";
import { defaultSelections, selectionErrors, unitPricePence } from "./sample-pricing";

const products = SAMPLE_BRANDS.flatMap((b) => b.categories.flatMap((c) => c.products));
const byId = (id: string) => products.find((p) => p.id === id)!;

describe("sample pricing", () => {
  it("pre-selects the first option of required single choices only", () => {
    expect(defaultSelections(byId("by-chicken"))).toEqual({ "by-chicken-size": ["by-chicken-regular"], "by-chicken-extras": [] });
  });

  it("adds option prices to the base price", () => {
    const biryani = byId("by-chicken");
    expect(unitPricePence(biryani, defaultSelections(biryani))).toBe(1095);
    expect(unitPricePence(biryani, { "by-chicken-size": ["by-chicken-large"], "by-chicken-extras": ["by-chicken-x0"] })).toBe(1095 + 200 + 120);
  });

  it("reports missing required choices and too many extras", () => {
    const wings = byId("cw-wings");
    expect(selectionErrors(wings.groups, {})).toEqual({ "cw-glaze": "Choose one." });
    expect(selectionErrors(wings.groups, defaultSelections(wings))).toEqual({});
    const g = { id: "g", name: "G", min: 0, max: 1, options: [{ id: "a", name: "A", priceDeltaPence: 0 }, { id: "b", name: "B", priceDeltaPence: 0 }] };
    expect(selectionErrors([g], { g: ["a", "b"] })).toEqual({ g: "Choose up to 1." });
  });

  it("uses whole pence and unique ids throughout the sample menu", () => {
    const ids = products.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of products) expect(Number.isInteger(p.pricePence)).toBe(true);
  });
});
