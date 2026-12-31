import type { CateringEventType, DeliveryProblem, QuoteAnswer } from '../generated/prisma/enums.js';

/** Most urgent first; an order is only ever in the first one that fits. */
export const ORDER_KINDS = ['refund', 'payment_lost', 'brought_back', 'not_accepted', 'late_delivery', 'late'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

export interface AttentionOrder {
  id: string;
  reference: string;
  locationId: string;
  locationName: string;
  timeZone: string;
  /** When it should be, or should have been, ready; for a delivery that is late: with the customer. */
  dueAt: string;
  totalPence: number;
  deliveryProblem: DeliveryProblem | null;
}
/** A kitchen that takes no online orders: nobody should forget it like that. `until` null = until someone switches them on. */
export interface AttentionKitchen {
  id: string;
  name: string;
  timeZone: string;
  until: string | null;
}
export interface AttentionRating {
  id: string;
  reference: string;
  locationName: string;
  rating: number;
}
/** A manager's new price waits for an admin (ADR 0044). `pricePence` null = the brand's price again. */
export interface AttentionPrice {
  id: string;
  dish: string;
  locationName: string;
  nowPence: number;
  pricePence: number | null;
  brandPricePence: number;
}
/** No name or contact details: those are on the enquiry's own page. */
export interface AttentionEnquiry {
  id: string;
  reference: string;
  eventType: CateringEventType;
  eventDate: string;
  guests: number;
  /** The customer's answer to the newest quote. */
  answer: { answer: QuoteAnswer; version: number; totalPence: number } | null;
}
/** `count` can be more than there are `items`: a list on the front page has to stay short. */
interface Group<K extends string, T> {
  kind: K;
  count: number;
  items: T[];
}
export type AttentionGroup = Group<'orders_off', AttentionKitchen> | Group<OrderKind, AttentionOrder> | Group<'price_request', AttentionPrice> | Group<'low_rating', AttentionRating> | Group<'quote_answered' | 'new_enquiry', AttentionEnquiry>;
