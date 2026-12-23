import type { CancelReason, Cancellation, OrderDiscount, OrderStatus } from "./storefront-types";

/** Staff views of orders, as the API returns them (no server-only code: the kitchen screen uses these too). */
export type PrepStatus = "waiting" | "preparing" | "ready";
export type KitchenLine = {
  id: string;
  name: string;
  brandName: string;
  options: string[];
  quantity: number;
  stationId: string | null;
  prepStatus: PrepStatus;
};
export type KitchenOrder = { id: string; reference: string; status: OrderStatus; collectionAt: string; lines: KitchenLine[] };
/** Takes back one tap. It names the tap, so pressing it twice can't take back anything else. */
export type Undo =
  | { step: "accept" }
  | { step: "complete" }
  | { step: "prep"; from: "preparing" | "ready"; lines: { id: string; to: "waiting" | "preparing" }[] };
export type KitchenBoard = {
  now: string;
  location: { id: string; name: string; timeZone: string };
  stations: { id: string; name: string }[];
  orders: KitchenOrder[];
  /** Cancelled a moment ago while someone may be cooking it. */
  cancelled: { id: string; reference: string }[];
};
export type OrderSummary = {
  id: string;
  reference: string;
  status: OrderStatus;
  locationName: string;
  timeZone: string;
  customerName: string;
  brandNames: string[];
  itemCount: number;
  totalPence: number;
  collectionAt: string;
  createdAt: string;
};
export type OrderPage = { orders: OrderSummary[]; nextCursor: string | null };
export type OrderDetail = Omit<OrderSummary, "brandNames" | "itemCount"> & {
  customerPhone: string;
  subtotalPence: number;
  discount: OrderDiscount | null;
  /** Loyalty offer and points together. */
  rewardsPence: number;
  vatPence: number;
  paymentStatus: "pending" | "succeeded" | "failed" | null;
  cancellation: Cancellation | null;
  lines: (KitchenLine & { stationName: string | null; unitPricePence: number; lineTotalPence: number })[];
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
/** Cancelling is possible until the food is handed over. */
export const canCancel = (status: OrderStatus) => ["placed", "accepted", "preparing", "ready"].includes(status);

type Tone = "neutral" | "success" | "warning" | "danger" | "info";
/** How staff see each status. (Customers get their own wording on the order page.) */
export const STATUS_LABEL: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Payment not finished", tone: "warning" },
  placed: { label: "New", tone: "info" },
  accepted: { label: "Accepted", tone: "neutral" },
  preparing: { label: "Preparing", tone: "warning" },
  ready: { label: "Ready", tone: "success" },
  completed: { label: "Collected", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};
