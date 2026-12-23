import { describe, expect, it } from "vitest";
import { firstChoice, fromItemForm, fromSettingsForm, toChoice, toItemForm, toSettingsForm, type CateringItem } from "./quotes";

const item = (id: string, over: Partial<CateringItem> = {}): CateringItem => ({ id, kind: "package", name: id, description: "", pricePence: 1000, minGuests: 10, isActive: true, ...over });
const items = [item("big", { minGuests: 100 }), item("off", { isActive: false }), item("small"), item("drinks", { kind: "per_guest" }), item("van", { kind: "fixed" })];

describe("catering quotes", () => {
  it("starts with a package that suits the guests, and no extras", () => {
    expect(firstChoice(items, 40)).toEqual({ guests: "40", packageId: "small", extraIds: [] });
    expect(firstChoice(items, 5).packageId).toBe("big"); // none suits: the API says how many it needs
    expect(firstChoice([], 5).packageId).toBe("");
  });

  it("starts a new version with what was in the last one, as far as it is still offered", () => {
    const line = (name: string, kind: CateringItem["kind"]) => ({ name, kind, description: "", unitPricePence: 1, quantity: 1, linePence: 1 });
    const last = { guests: 120, lines: [line("big", "package"), line("van", "fixed"), line("gone", "per_guest")] };
    expect(firstChoice(items, 40, last)).toEqual({ guests: "120", packageId: "big", extraIds: ["van"] });
  });

  it("reads what people type, and turns nonsense into something the API refuses", () => {
    expect(toChoice({ guests: " 40 ", packageId: "a", extraIds: [] }).guests).toBe(40);
    expect(toChoice({ guests: "4o", packageId: "a", extraIds: [] }).guests).toBe(0);
    expect(fromItemForm(toItemForm(item("small", { pricePence: 1350 })))).toEqual({ name: "small", description: "", pricePence: 1350, minGuests: 10 });
    expect(fromItemForm({ kind: "fixed", name: "x", description: "", price: "free", minGuests: "50" })).toMatchObject({ pricePence: 0, minGuests: 1 });
    expect(fromSettingsForm({ depositPercent: "30%", validDays: "14", vatPercent: "17.5 %" })).toEqual({ depositPercent: 30, validDays: 14, vatRateBps: 1750 });
    expect(fromSettingsForm({ depositPercent: "", validDays: "x", vatPercent: "" })).toEqual({ depositPercent: -1, validDays: 0, vatRateBps: -1 });
    expect(toSettingsForm({ depositPercent: 0, validDays: 7, vatRateBps: 1750 })).toEqual({ depositPercent: "0", validDays: "7", vatPercent: "17.5" });
  });
});
