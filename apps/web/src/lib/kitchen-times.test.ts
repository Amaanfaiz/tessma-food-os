// @vitest-environment node
import { describe, expect, it } from "vitest";
import { laterTimes, waitText } from "./kitchen-times";

const at = (time: string) => `2026-12-15T${time}:00.000Z`;

describe("another time for an order", () => {
  it("offers the next three, counted from the first promise, and never one that has passed", () => {
    const times = (collectionAt: string, now: string) => laterTimes({ collectionAt: at(collectionAt), promisedAt: at("18:30") }, at(now)).map((t) => `${t.minutes} ${t.at.slice(11, 16)}`);
    expect(times("18:30", "18:00")).toEqual(["10 18:40", "20 18:50", "30 19:00"]);
    expect(times("18:40", "18:00")).toEqual(["20 18:50", "30 19:00", "40 19:10"]);
    expect(times("18:30", "18:50")).toEqual(["30 19:00", "40 19:10", "50 19:20"]);
    expect(times("18:30", "23:00")).toEqual([]);
  });

  it("says how long a new order takes", () => {
    expect(waitText({ minutes: 20, openOrders: 0, extra: null }, "Europe/London")).toBe("A new order takes about 20 minutes.");
    expect(waitText({ minutes: 45, openOrders: 9, extra: { minutes: 10, until: at("19:20") } }, "Europe/London")).toBe("A new order takes about 45 minutes, with 10 added until 19:20.");
  });
});
