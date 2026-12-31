// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { KitchenOrder } from "./order-types";
import { alarmDue, unanswered } from "./unanswered";

const at = (time: string) => `2026-12-15T${time}.000Z`;
const order = (id: string, answerBy: string | null) => ({ id, answerBy: answerBy && at(answerBy) }) as KitchenOrder;

describe("a new order nobody accepts", () => {
  it("counts from its moment, never once it is accepted", () => {
    const orders = [order("a", "12:00:00"), order("b", "12:00:01"), order("c", null)];
    expect(unanswered({ orders, now: at("12:00:00") }).map((o) => o.id)).toEqual(["a"]);
  });

  it("sounds three times, a minute apart, however often the screen looks", () => {
    const sounded = new Map<string, number>();
    const due = (now: string, orders = [order("a", "12:00:00")]) => alarmDue({ orders, now: at(now) }, sounded);
    const times = ["11:59:59", "12:00:00", "12:00:01", "12:00:59", "12:01:00", "12:01:30", "12:02:00", "12:03:00", "12:30:00"];
    expect(times.filter((t) => due(t))).toEqual(["12:00:00", "12:01:00", "12:02:00"]);
    // Another order has its own three.
    expect(due("12:30:00", [order("a", "12:00:00"), order("b", "12:30:00")])).toBe(true);
  });

  it("two at once make one sound, and a screen opened long after stays quiet", () => {
    const orders = [order("a", "12:00:00"), order("b", "12:00:00")];
    const sounded = new Map<string, number>();
    expect(alarmDue({ orders, now: at("12:00:05") }, sounded)).toBe(true);
    expect(alarmDue({ orders, now: at("12:00:06") }, sounded)).toBe(false);
    expect(alarmDue({ orders, now: at("12:10:00") }, new Map())).toBe(false);
  });
});
