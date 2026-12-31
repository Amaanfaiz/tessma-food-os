import { z } from 'zod';
import { customerName } from '../checkout/checkout.schemas.js';
import { ukPhone } from '../common/uk-phone.js';
import { calendarDate } from '../collection/collection.schemas.js';
import { CateringEventType, type CateringStatus } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import type { QuoteState, QuoteView } from './quotes.schemas.js';

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`).default('');

/** The customer's form. Whether the date is still to come is checked in the service, by the kitchen's clock. */
export const cateringEnquirySchema = z.strictObject({
  /** Made by the browser for one filled-in form; a retry sends the same one. */
  idempotencyKey: z.uuid('Must be a UUID.'),
  eventType: z.enum(CateringEventType, 'Choose the kind of event.'),
  eventDate: calendarDate,
  guests: z.int('Enter the number of guests.').min(1, 'Enter 1 to 5000.').max(5000, 'Enter 1 to 5000.'),
  venue: z.string().trim().min(1, 'Enter where the event is.').max(200, 'Use 200 characters or fewer.'),
  /** Total, in pence; null = not said. */
  budgetPence: z.int('Enter an amount like 500.').min(1, 'Enter an amount like 500.').max(100_000_000, 'This amount is too high.').nullable().default(null),
  dietaryNeeds: optionalText(500),
  message: optionalText(1000),
  name: customerName,
  phone: ukPhone,
  email: z.string().trim().toLowerCase().max(254, 'Email is too long.').pipe(z.email('Enter a valid email address.')),
});
export type NewCateringEnquiry = z.infer<typeof cateringEnquirySchema>;

/** open = somebody still has to do something. */
export const CATERING_VIEWS = { open: ['new', 'contacted'], closed: ['won', 'lost'] } as const satisfies Record<string, CateringStatus[]>;

export const listEnquiriesSchema = z.strictObject({
  view: z.enum(['open', 'closed']).default('open'),
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListEnquiries = z.infer<typeof listEnquiriesSchema>;

/** A new status, a note, or both. "new" can't be chosen: somebody has looked at it now. */
export const enquiryUpdateSchema = z.strictObject({
  status: z.enum(['contacted', 'won', 'lost'], 'Choose a status.'),
  note: optionalText(1000),
});
export type EnquiryUpdate = z.infer<typeof enquiryUpdateSchema>;

export interface EnquirySummary {
  id: string;
  reference: string;
  status: CateringStatus;
  eventType: CateringEventType;
  /** YYYY-MM-DD */
  eventDate: string;
  guests: number;
  customerName: string;
  createdAt: string;
  /** The newest quote; null = none yet. */
  quote: { state: QuoteState; totalPence: number } | null;
}
export interface EnquiryDetail extends EnquirySummary {
  venue: string;
  budgetPence: number | null;
  dietaryNeeds: string;
  message: string;
  customerPhone: string;
  customerEmail: string;
  /** Newest first. */
  quotes: QuoteView[];
  /** What happened, oldest first. `by: null` = the customer. */
  history: { status: CateringStatus; note: string; at: string; by: string | null }[];
}
