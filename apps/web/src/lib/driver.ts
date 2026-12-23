import type { Message } from "./messages";
import type { DeliveryProblem } from "./order-types";
import type { Arrival } from "./storefront-types";

/** The driver's page, as the API returns it (ADR 0020). */
type Delivery = { id: string; reference: string; locationName: string; timeZone: string; arrival: Arrival; itemCount: number };
export type WaitingDelivery = Delivery & { /** First half of the postcode. */ area: string };
export type MyDelivery = Delivery & {
  customerName: string;
  customerPhone: string;
  /** From the customer: "ring the bell". */
  note: string | null;
  address: { line1: string; line2: string | null; city: string; postcode: string };
  lines: { name: string; options: string[]; quantity: number }[];
  /** With this customer (ADR 0025). */
  messages: Message[];
};
export type DriverBoard = { now: string; mine: MyDelivery[]; waiting: WaitingDelivery[]; cancelled: { id: string; reference: string }[] };
/** `mistake`: took it by accident, so the kitchen has nothing to solve. */
export type ReturnReason = DeliveryProblem | "mistake";
export type DriverStep = { step: "take" } | { step: "delivered" } | { step: "return"; reason: ReturnReason };

/**
 * Opens the phone's maps app, or Google Maps in the browser: a plain link, so no key, no account and no cost.
 * Only the address goes in it, never the customer's name or phone, and only when the driver presses it.
 */
export function mapsLink({ line1, city, postcode }: MyDelivery["address"]): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${line1}, ${city}, ${postcode}` })}`;
}

/** "07700 900123" → "tel:07700900123" */
export const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
