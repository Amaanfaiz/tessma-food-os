import { describe, expect, it } from "vitest";
import { averageOrder, axisPounds, axisTop, change, columns, type SalesDay } from "./sales";

const days = (n: number, from = "2026-07-01"): SalesDay[] =>
  Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10),
    orders: 1,
    salesPence: 100 + i,
  }));

describe("change", () => {
  it("says how much more or less", () => {
    expect(change(112, 100, "the same day last week")).toBe("+12% on the same day last week");
    expect(change(50, 100, "the 7 days before")).toBe("−50% on the 7 days before");
    expect(change(1001, 1000, "the 4 weeks before")).toBe("About the same as the 4 weeks before");
  });
  it("uses words when there is nothing to compare with", () => {
    expect(change(5, 0, "the 7 days before")).toBe("Nothing to compare with yet");
  });
});

describe("columns", () => {
  it("one per day up to four weeks", () => {
    expect(columns(days(7)).map((c) => c.label)[0]).toBe("Wed");
    expect(columns(days(28))).toHaveLength(28);
    expect(columns(days(28))[27]).toMatchObject({ label: "28 Jul", name: "Tuesday 28 July" });
  });
  it("one per week for 13 weeks, with nothing lost", () => {
    const all = days(91);
    const weeks = columns(all);
    expect(weeks).toHaveLength(13);
    expect(weeks[0]).toMatchObject({ name: "1 Jul to 7 Jul", orders: 7 });
    expect(weeks.reduce((n, w) => n + w.salesPence, 0)).toBe(all.reduce((n, d) => n + d.salesPence, 0));
  });
});

it("the axis ends on a round number at or above the highest column", () => {
  expect([0, 1000, 1001, 4999, 12_000, 990_000].map(axisTop)).toEqual([1000, 1000, 2000, 5000, 20_000, 1_000_000]);
  expect([axisPounds(2500, 5000), axisPounds(0, 5000), axisPounds(1_000_000, 2_000_000)]).toEqual(["£25", "£0", "£10K"]);
});

it("the average order, or a dash without orders", () => {
  expect(averageOrder({ orders: 3, salesPence: 1000, vatPence: 0 })).toBe("£3.33");
  expect(averageOrder({ orders: 0, salesPence: 0, vatPence: 0 })).toBe("–");
});
