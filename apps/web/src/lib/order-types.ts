import type { OrdersOff } from "./storefront-types";
import type { KitchenMessage } from "./messages";
import type { Arrival, CancelReason, Cancellation, OrderDiscount, OrderStatus } from "./storefront-types";

/** Staff views of orders, as the API returns them (no server-only code: the kitchen screen uses these too). */
export type PrepStatus = "waiting" | "preparing" | "ready";
export type KitchenLine = {
  id: string;
  name: string;
  brandName: string;
  options: string[];
  quantity: number;
  /** The customer's wish for this dish. */
  note: string | null;
  stationId: string | null;
  prepStatus: PrepStatus;
};
/** Where an order was taken, and whether it still has to be paid (ADR 0022). */
export type OrderOrigin = {
  channel: "online" | "counter" | "phone";
  /** Eaten in, at this table. */
  tableLabel: string | null;
  /** Has to be paid before it is handed over. */
  unpaid: boolean;
};
/** "Table 12", "Takeaway", "Phone order". Nothing for an online order: that is the usual kind. */
export function originText({ channel, tableLabel }: Pick<OrderOrigin, "channel" | "tableLabel">): string | null {
  if (tableLabel) return `Table ${tableLabel}`;
  return { online: null, counter: "Takeaway", phone: "Phone order" }[channel];
}
/** `declined`: the kitchen said no. */
export type CancelRequest = { reason: string; at: string; declined: boolean };
/** Why a driver brought an order back. */
export type DeliveryProblem = "nobody_home" | "wrong_address" | "refused" | "other";
export type KitchenOrder = OrderOrigin & {
  id: string;
  reference: string;
  status: OrderStatus;
  /** When it must be ready. */
  collectionAt: string;
  /** What the customer was told first. */
  promisedAt: string;
  /** Of a new order: when somebody must have accepted it. null = accepted. */
  answerBy: string | null;
  isDelivery: boolean;
  /** What the customer is allergic to. Must be confirmed when accepting (ADR 0021). */
  allergies: string | null;
  /** To pack with it, only when asked for. */
  cutlerySets: number;
  napkins: boolean;
  /** Null = no driver has it, or the kitchen sent it out itself. */
  driverName: string | null;
  deliveryProblem: DeliveryProblem | null;
  /** What the kitchen wrote to the customer. */
  messages: KitchenMessage[];
  /** The customer wants to cancel it, after the kitchen accepted. */
  cancelRequest: CancelRequest | null;
  lines: KitchenLine[];
};
/** Takes back one tap. It names the tap, so pressing it twice can't take back anything else. */
export type Undo =
  | { step: "accept" }
  | { step: "send_out" }
  | { step: "complete" }
  | { step: "prep"; from: "preparing" | "ready"; lines: { id: string; to: "waiting" | "preparing" }[] };
/** How long a new order takes now, in all. `extra`: what staff added for a while. */
export type KitchenWait = { minutes: number; openOrders: number; extra: { minutes: number; until: string } | null };
export type KitchenBoard = {
  now: string;
  /** `autoAccept`: new orders are accepted without a tap, except with an allergy. */
  location: { id: string; name: string; timeZone: string; autoAccept: boolean; ordersOff: OrdersOff | null; wait: KitchenWait };
  stations: { id: string; name: string }[];
  orders: KitchenOrder[];
  /** Cancelled a moment ago while someone may be cooking it. */
  cancelled: { id: string; reference: string }[];
};
export type OrderSummary = OrderOrigin & {
  id: string;
  reference: string;
  status: OrderStatus;
  locationName: string;
  timeZone: string;
  /** null = a counter order without a name. */
  customerName: string | null;
  brandNames: string[];
  itemCount: number;
  totalPence: number;
  collectionAt: string;
  /** null = collected. */
  delivery: Arrival | null;
  createdAt: string;
};
export type OrderPage = { orders: OrderSummary[]; nextCursor: string | null };
export type OrderDetail = Omit<OrderSummary, "brandNames" | "itemCount" | "delivery"> & {
  customerPhone: string | null;
  delivery: (Arrival & { line1: string; line2: string | null; city: string; postcode: string; note: string | null; feePence: number }) | null;
  subtotalPence: number;
  discount: OrderDiscount | null;
  /** Loyalty offer and points together. */
  rewardsPence: number;
  vatPence: number;
  /** On the bill of guests who haven't paid yet (ADR 0028). */
  openTable: { locationId: string; tableId: string } | null;
  /** authorized = held on the card until the kitchen accepts. */
  paymentStatus: "pending" | "authorized" | "succeeded" | "failed" | null;
  /** null = not paid yet. */
  paymentMethod: "online" | "cash" | "card" | null;
  /** Online, without a card. */
  paymentSimulated: boolean;
  cancellation: Cancellation | null;
  lines: (KitchenLine & { stationName: string | null; unitPricePence: number; lineTotalPence: number })[];
  allergies: string | null;
  /** To pack with it, only when asked for. */
  cutlerySets: number;
  napkins: boolean;
  driverName: string | null;
  deliveryProblem: DeliveryProblem | null;
  messages: KitchenMessage[];
  cancelRequest: CancelRequest | null;
  history: { status: OrderStatus; at: string; by: string | null; undone: boolean }[];
};
export type StationSetup = {
  stations: { id: string; name: string; isActive: boolean }[];
  categories: { id: string; name: string; brandName: string; stationId: string | null }[];
};

/** Why staff cancel an order, in their words. The customer's words are in order-status-text. */
export const CANCEL_REASONS: Record<CancelReason, string> = {
  sold_out: "Sold out",
  too_busy: "Too busy to make it in time",
  kitchen_closed: "The kitchen has to close",
  customer_asked: "The customer asked",
  other: "Something else",
};
/** In the driver's words, for the driver's choice and for the kitchen. */
export const DELIVERY_PROBLEMS: Record<DeliveryProblem, string> = {
  nobody_home: "Nobody came to the door",
  wrong_address: "The address is wrong",
  refused: "The customer didn’t want it",
  other: "Something else",
};
/** Cancelling is possible until the food is handed over. */
export const canCancel = (status: OrderStatus) => ["placed", "accepted", "preparing", "ready", "out_for_delivery"].includes(status);

type Tone = "neutral" | "success" | "warning" | "danger" | "info";
const STATUS_LABEL: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Payment not finished", tone: "warning" },
  placed: { label: "New", tone: "info" },
  accepted: { label: "Accepted", tone: "neutral" },
  preparing: { label: "Preparing", tone: "warning" },
  ready: { label: "Ready", tone: "success" },
  out_for_delivery: { label: "Out for delivery", tone: "info" },
  completed: { label: "Collected", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};
/** How staff see each status. (Customers get their own wording on the order page.) */
export const statusLabel = (status: OrderStatus, isDelivery: boolean) =>
  status === "completed" && isDelivery ? { ...STATUS_LABEL.completed, label: "Delivered" } : STATUS_LABEL[status];
