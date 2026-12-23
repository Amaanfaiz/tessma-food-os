import type { KitchenBoard, KitchenLine, KitchenOrder, Undo } from "./order-types";

/** What one kitchen screen shows: a station's id, every dish, or the dishes nobody has been given. */
export const ALL = "all";
export const NO_STATION = "none";

export type Ticket = { order: KitchenOrder; lines: KitchenLine[] };
export type StationTab = { key: string; name: string; count: number };

const cooking = (o: KitchenOrder) => o.status === "placed" || o.status === "accepted" || o.status === "preparing";
const atStation = (line: KitchenLine, station: string) =>
  station === ALL || (station === NO_STATION ? line.stationId === null : line.stationId === station);

/** Orders with work left for this screen, split by what to do next. Cooked orders wait on the "all" screen, until they are collected or delivered. */
export function tickets(orders: KitchenOrder[], station: string): { fresh: Ticket[]; cooking: Ticket[]; collect: Ticket[]; send: Ticket[]; out: Ticket[] } {
  const shown = orders
    .map((order) => ({ order, lines: order.lines.filter((l) => atStation(l, station)) }))
    .filter(({ order, lines }) => cooking(order) && lines.length > 0 && (station === ALL || lines.some((l) => l.prepStatus !== "ready")));
  const cooked = (status: KitchenOrder["status"], isDelivery: boolean) =>
    station === ALL ? orders.filter((o) => o.status === status && o.isDelivery === isDelivery).map((order) => ({ order, lines: order.lines })) : [];
  return {
    fresh: shown.filter((t) => t.order.status === "placed"),
    cooking: shown.filter((t) => t.order.status !== "placed"),
    collect: cooked("ready", false),
    send: cooked("ready", true),
    out: cooked("out_for_delivery", true),
  };
}

/** One tab per station with its open orders. "No station" appears only when a dish has none, so none is ever lost. */
export function stationTabs(board: KitchenBoard): StationTab[] {
  const count = (key: string) => Object.values(tickets(board.orders, key)).flat().length;
  const tabs = [{ key: ALL, name: "All" }, ...board.stations.map((s) => ({ key: s.id, name: s.name }))].map((t) => ({ ...t, count: count(t.key) }));
  const lost = count(NO_STATION);
  return lost > 0 ? [...tabs, { key: NO_STATION, name: "No station", count: lost }] : tabs;
}

/** How to take back a "Start" or "Ready" tap: each dish returns to what it was in `before`, the order as it was tapped. */
export function undoPrep(before: KitchenOrder, lineIds: string[], from: "preparing" | "ready"): Undo {
  const lines = before.lines.flatMap(({ id, prepStatus }) =>
    lineIds.includes(id) && prepStatus !== "ready" && prepStatus !== from ? [{ id, to: prepStatus }] : [],
  );
  return { step: "prep", from, lines };
}
