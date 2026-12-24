import type { OrderStatus } from "./storefront-types";
import type { TillOrderInput, TillReceipt } from "./till";

/** Tables and the bill of the guests at each, as the API returns them (ADR 0028). */
export type Table = { id: string; label: string; seats: number; isActive: boolean };
export type FloorTable = Table & {
  /** null = free. `ready` and `cooking` count rounds. */
  bill: { id: string; openedAt: string; totalPence: number; ready: number; cooking: number } | null;
};
export type Floor = { now: string; location: { id: string; name: string }; tables: FloorTable[] };
export type BillRound = {
  id: string;
  reference: string;
  status: OrderStatus;
  sentAt: string;
  by: string | null;
  allergies: string | null;
  totalPence: number;
  lines: { id: string; name: string; brandName: string; options: string[]; quantity: number; note: string | null; lineTotalPence: number }[];
};
export type TableBill = { id: string; openedAt: string; totalPence: number; vatPence: number; rounds: BillRound[] };
export type TableDetail = { now: string; location: { id: string; name: string; timeZone: string }; table: Table; bill: TableBill | null };

/** `billId`: the bill the waiter was looking at; null = the table was free. */
export type RoundInput = Pick<TillOrderInput, "idempotencyKey" | "lines" | "allergies" | "expectedTotalPence"> & { billId: string | null };
export type PaidBill = { totalPence: number; method: "cash" | "card" | null };
/** `code: "table_changed"`: other guests, another total, or a colleague was first. The page shows the table as it is now. */
export type TableFailure = { ok: false; code: string; message: string; fieldErrors?: Record<string, string>; orderId?: string };
export type RoundResult = { ok: true; order: TillReceipt } | TableFailure;
export type PayResult = { ok: true; paid: PaidBill } | TableFailure;

/** "25 min", "1 h 5 min" */
export function sittingFor(openedAt: string, now: string): string {
  const minutes = Math.max(0, Math.floor((Date.parse(now) - Date.parse(openedAt)) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const STATUS: Partial<Record<OrderStatus, { label: string; tone: "info" | "warning" | "success" | "neutral" | "danger" }>> = {
  placed: { label: "Sent", tone: "info" },
  accepted: { label: "Accepted", tone: "info" },
  preparing: { label: "Cooking", tone: "warning" },
  ready: { label: "Ready to serve", tone: "success" },
  completed: { label: "Served", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};
/** In a waiter's words. */
export const roundStatus = (status: OrderStatus) => STATUS[status] ?? { label: status, tone: "neutral" as const };

/** What the guests said last, so nobody has to ask twice. Null = no allergy so far. */
export const knownAllergy = (bill: TableBill | null) => bill?.rounds.findLast((r) => r.allergies !== null && r.status !== "cancelled")?.allergies ?? null;
/** Rounds the guests don't have yet. */
export const notServed = (bill: TableBill) => bill.rounds.filter((r) => r.status !== "completed" && r.status !== "cancelled");
