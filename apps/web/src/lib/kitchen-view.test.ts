import { describe, expect, it } from "vitest";
import { ALL, NO_STATION, stationTabs, tickets } from "./kitchen-view";
import type { KitchenOrder, PrepStatus } from "./order-types";
import type { OrderStatus } from "./storefront-types";

const order = (id: string, status: OrderStatus, lines: [station: string | null, prep: PrepStatus][]): KitchenOrder => ({
  id,
  reference: id,
  status,
  isDelivery: false, channel: "online", tableLabel: null, unpaid: false, allergies: null, cutlerySets: 0, napkins: false, driverName: null, deliveryProblem: null, messages: [], cancelRequest: null, collectionAt: "2026-12-15T13:00:00.000Z", promisedAt: "2026-12-15T13:00:00.000Z", answerBy: null,
  lines: lines.map(([stationId, prepStatus], i) => ({
    id: `${id}-${i}`, name: "Dish", brandName: "B", options: [], quantity: 1, note: null, stationId, prepStatus,
  })),
});
const ids = (list: { order: KitchenOrder }[]) => list.map((t) => t.order.id);

describe("kitchen view", () => {
  const orders = [
    order("new", "placed", [["grill", "waiting"], ["fryer", "waiting"]]),
    order("half", "preparing", [["grill", "ready"], ["fryer", "preparing"]]),
    order("done", "ready", [["grill", "ready"]]),
    order("lost", "accepted", [[null, "waiting"]]),
  ];

  it("a station sees only its own unfinished dishes", () => {
    const grill = tickets(orders, "grill");
    expect(ids(grill.fresh)).toEqual(["new"]);
    expect(grill.fresh[0].lines).toHaveLength(1);
    expect(ids(grill.cooking)).toEqual([]);
    expect(ids(tickets(orders, "fryer").cooking)).toEqual(["half"]);
  });

  it("the all screen sees everything, including orders ready to hand over", () => {
    const all = tickets(orders, ALL);
    expect([ids(all.fresh), ids(all.cooking), ids(all.collect), ids(all.send), ids(all.out)]).toEqual([["new"], ["half", "lost"], ["done"], [], []]);
  });

  it("dishes without a station get their own tab, only when there are some", () => {
    const board = { now: "", location: { id: "l", name: "L", timeZone: "Europe/London", autoAccept: false, ordersOff: null, wait: { minutes: 20, openOrders: 0, extra: null } }, stations: [{ id: "grill", name: "Grill" }], cancelled: [], orders };
    expect(stationTabs(board).map((t) => [t.key, t.count])).toEqual([[ALL, 4], ["grill", 1], [NO_STATION, 1]]);
    expect(stationTabs({ ...board, orders: orders.slice(0, 3) }).map((t) => t.key)).toEqual([ALL, "grill"]);
  });
});
