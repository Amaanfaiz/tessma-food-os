import { describe, expect, it } from "vitest";
import { offer, perCustomer, toForm, toSettings, whereAndWhen, type Discount, type DiscountForm } from "./discounts";

const form = (over: Partial<DiscountForm>): DiscountForm => ({ code: "TEN", kind: "percent", value: "10", minSpend: "", firstDay: "2026-07-01", lastDay: "", maxUses: "", from: "", until: "", locationIds: "", often: "any", times: "", ...over });

describe("discount form", () => {
  it("reads percentages and pounds", () => {
    expect(toSettings(form({ value: "10 %" }), true)).toMatchObject({ value: 10, minSpendPence: 0, lastDay: null, maxUses: null, isActive: true });
    expect(toSettings(form({ kind: "amount", value: "£5", minSpend: "20.50", maxUses: "100" }), true)).toMatchObject({ value: 500, minSpendPence: 2050, maxUses: 100 });
  });
  it("never turns something unreadable into 'no limit' or 'no minimum'", () => {
    expect(toSettings(form({ value: "ten", minSpend: "lots", maxUses: "a few" }), true)).toMatchObject({ value: 0, minSpendPence: -1, maxUses: 0 });
    expect(toSettings(form({ value: "12.5" }), true).value).toBe(0);
  });
  it("reads kitchens and hours, and half a time is never 'all day'", () => {
    expect(toSettings(form({}), true)).toMatchObject({ hours: null, locationIds: [] });
    expect(toSettings(form({ from: "17:00", until: "21:00", locationIds: "a,b" }), true)).toMatchObject({ hours: { from: "17:00", until: "21:00" }, locationIds: ["a", "b"] });
    expect(toSettings(form({ from: "17:00" }), true).hours).toEqual({ from: "17:00", until: "" });
    expect(whereAndWhen({ hours: null, locationNames: [] })).toBeNull();
    expect(whereAndWhen({ hours: { from: "17:00", until: "21:00" }, locationNames: [] })).toBe("Only 17:00 to 21:00");
    expect(whereAndWhen({ hours: { from: "17:00", until: "21:00" }, locationNames: ["Main"] })).toBe("Only at Main, 17:00 to 21:00");
  });
  it("reads how often a customer may use it, and an unreadable number is never 'no limit'", () => {
    const often = (over: Partial<DiscountForm>) => toSettings(form(over), true).maxUsesPerCustomer;
    expect([often({ often: "once" }), often({ often: "any" }), often({ often: "times", times: "3" }), often({ often: "times", times: "few" }), often({ often: "" })]).toEqual([1, null, 3, 0, 0]);
    expect([1, 3, null].map((n) => perCustomer({ maxUsesPerCustomer: n }))).toEqual(["Once per customer, signed in", "Up to 3 times per customer, signed in", null]);
    const saved = (n: number | null) => toForm({ kind: "percent", value: 10, minSpendPence: 0, maxUses: null, hours: null, locationIds: [] as string[], maxUsesPerCustomer: n } as Discount);
    expect([saved(1), saved(3), saved(null)].map((f) => [f.often, f.times])).toEqual([["once", ""], ["times", "3"], ["any", ""]]);
  });
  it("shows a saved discount as it was typed", () => {
    const saved = { code: "FIVE", kind: "amount", value: 500, minSpendPence: 2000, firstDay: "2026-07-01", lastDay: null, maxUses: null, maxUsesPerCustomer: null, hours: null, locationIds: [] as string[] } as Discount;
    expect(toForm(saved)).toEqual(form({ code: "FIVE", kind: "amount", value: "5.00", minSpend: "20.00" }));
    expect(offer(saved)).toBe("£5.00 off orders from £20.00");
    expect(offer({ kind: "percent", value: 10, minSpendPence: 0 })).toBe("10% off");
  });
});
