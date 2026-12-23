import { z } from 'zod';
import type { ConsentSource, OfferChannel, OrderStatus } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';

/** What the views mean. The answer includes them, so a screen never has to repeat a number. */
export const GROUP_RULES = { regularOrders: 3, regularDays: 90, newDays: 30, awayDays: 60 } as const;
export type GroupRules = typeof GROUP_RULES;

export const CUSTOMER_VIEWS = ['all', 'regular', 'new', 'away', 'email', 'sms'] as const;

export const searchCustomersSchema = z.strictObject({
  view: z.enum(CUSTOMER_VIEWS).default('all'),
  /** Part of a name, an email address or a phone number. */
  search: z.string().trim().max(100, 'Use 100 characters or fewer.').default(''),
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.int().min(1).max(100).default(50),
});
export type SearchCustomers = z.infer<typeof searchCustomersSchema>;

/** Staff can only stop offers, never start them for someone. */
export const stopOffersSchema = z.strictObject({ channel: z.enum(['email', 'sms'], 'Choose email or text.') });
export type StopOffers = z.infer<typeof stopOffersSchema>;

export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  joinedAt: string;
  /** Paid and not cancelled. */
  orders: number;
  spentPence: number;
  lastOrderAt: string | null;
  offers: { email: boolean; sms: boolean };
}
export interface CustomerPage {
  customers: CustomerSummary[];
  nextCursor: string | null;
  rules: GroupRules;
}
export interface CustomerDetail extends CustomerSummary {
  favouriteBrand: string | null;
  /** null = no loyalty programme. */
  points: number | null;
  recentOrders: { id: string; reference: string; status: OrderStatus; isDelivery: boolean; createdAt: string; locationName: string; brandNames: string[]; totalPence: number }[];
  /** Newest first. `by`: the member of staff; null = the customer. */
  consents: { channel: OfferChannel; granted: boolean; wording: string; source: ConsentSource; by: string | null; at: string }[];
}
