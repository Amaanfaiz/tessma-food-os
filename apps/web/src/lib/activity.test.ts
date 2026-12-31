import { describe, expect, it } from "vitest";
import { actionText, details } from "./activity";

const lines = (changes: unknown) => details(changes).map((d) => `${d.label}: ${d.text}`);

describe("activity log wording", () => {
  it("says what was done, also for an action it doesn't know", () => {
    expect(actionText("product.updated")).toBe("Changed dish");
    expect(actionText("product.price_approved")).toBe("Approved a price for");
    expect(lines({ pricePence: 1050, startsOn: "2026-07-15", kitchen: "Test Kitchen" })).toEqual(["Price: £10.50", "Starts: Wednesday 15 July 2026", "Kitchen: Test Kitchen"]);
    expect(actionText("loyalty_card.stamped")).toBe("Loyalty card stamped");
  });

  it("writes money, percentages, dates and yes or no in words, without ids", () => {
    expect(lines({ pricePence: 895, isAvailable: false, categoryId: "x", allergens: ["milk", "cereals_gluten"], description: "" })).toEqual([
      "Price: £8.95", "Available: No", "Allergens: milk, cereals gluten", "Description: Empty",
    ]);
    expect(lines({ kind: "percent", value: 10, lastDay: null, firstDay: "2026-07-01" })).toEqual([
      "Kind: percent", "Value: 10%", "Last day: None", "First day: Wednesday 1 July 2026",
    ]);
    expect(lines({ kind: "amount", value: 500 })).toEqual(["Kind: amount", "Value: £5.00"]);
    expect(lines({ rateBps: 2000, locationIds: ["a", "b"] })).toEqual(["Rate: 20%", "Kitchens: 2"]);
  });

  it("writes opening hours", () => {
    expect(lines({ hours: [{ weekday: 1, opens: "11:00", closes: "14:00" }, { weekday: 7, opens: "12:00", closes: "15:00" }] })).toEqual([
      "Hours: Mon 11:00–14:00, Sun 12:00–15:00",
    ]);
    expect(lines({ date: "2026-12-25", hours: null })).toEqual(["Date: Friday 25 December 2026", "Hours: Closed all day"]);
  });

  it("survives anything", () => {
    for (const odd of [null, undefined, "x", 3, [], {}]) expect(details(odd)).toEqual([]);
    expect(lines({ thing: { deep: 1 }, count: 1.5, pricePence: 1.5 })).toEqual(["Thing: Changed", "Count: 1.5", "Price: 1.5"]);
  });
});
