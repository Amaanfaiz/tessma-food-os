import type { CateringEventType, DeliveryProblem, QuoteAnswer } from '../generated/prisma/enums.js';

/** Most urgent first; an order is only ever in the first one that fits. */
export const ORDER_KINDS = ['refund', 'brought_back', 'not_accepted', 'late_delivery', 'late'] as const;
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
export interface AttentionRating {
  id: string;
  reference: string;
  locationName: string;
  rating: number;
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
export type AttentionGroup = Group<OrderKind, AttentionOrder> | Group<'low_rating', AttentionRating> | Group<'quote_answered' | 'new_enquiry', AttentionEnquiry>;
