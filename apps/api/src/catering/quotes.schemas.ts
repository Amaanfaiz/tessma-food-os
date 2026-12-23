import { z } from 'zod';
import { CateringItemKind, type CateringEventType } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import type { QuotePrice } from './quote-price.js';

const whole = (min: number, max: number) => z.int(`Enter ${min} to ${max}.`).min(min, `Enter ${min} to ${max}.`).max(max, `Enter ${min} to ${max}.`);
const PRICE = 'Enter a price from 0.01 to 5000.00.';
const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const guests = whole(1, 5000);

const itemFields = {
  name: text(80).min(1, 'Enter a name.'),
  description: text(300).default(''),
  pricePence: z.int(PRICE).min(1, PRICE).max(500_000, PRICE),
  /** Only means something for a package. */
  minGuests: guests.default(1),
};
export const newItemSchema = z.strictObject({ kind: z.enum(CateringItemKind, 'Choose what it is.'), ...itemFields });
export type NewItem = z.infer<typeof newItemSchema>;
/** Everything but the kind. No delete: switch it off. */
export const itemSchema = z.strictObject({ ...itemFields, isActive: z.boolean() });
export type ItemChange = z.infer<typeof itemSchema>;

export const settingsSchema = z.strictObject({ depositPercent: whole(0, 100), validDays: whole(1, 90), vatRateBps: z.int('Enter 0 to 100.').min(0, 'Enter 0 to 100.').max(10_000, 'Enter 0 to 100.') });
export type QuoteSettings = z.infer<typeof settingsSchema>;
/** Until an admin saves their own. */
export const SUGGESTED_SETTINGS: QuoteSettings = { depositPercent: 30, validDays: 14, vatRateBps: 2000 };

const choice = {
  guests,
  packageId: uuid,
  extraIds: z.array(uuid).max(20, 'Choose at most 20 extras.').refine((ids) => new Set(ids).size === ids.length, 'Choose each extra once.').default([]),
};
export const previewSchema = z.strictObject(choice);
export type QuoteChoice = z.infer<typeof previewSchema>;
export const newQuoteSchema = z.strictObject({
  ...choice,
  message: text(500).default(''),
  /** The number this quote will get: a second press, or a colleague's quote in between, is a 409. */
  version: z.int().min(1),
  /** The total on the admin's screen; if prices changed meanwhile, nothing is made. */
  expectedTotalPence: z.int().min(0),
});
export type NewQuote = z.infer<typeof newQuoteSchema>;

export const quoteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Not a quote link.');
export const answerSchema = z.strictObject({ answer: z.enum(['accepted', 'declined'], 'Choose accept or decline.') });
export type Answer = z.infer<typeof answerSchema>;

export interface CateringItemView {
  id: string;
  kind: CateringItemKind;
  name: string;
  description: string;
  pricePence: number;
  minGuests: number;
  isActive: boolean;
}
export interface CateringMenu {
  items: CateringItemView[];
  settings: QuoteSettings;
}

/** open = can be answered. closed = the enquiry was finished without this quote. */
export type QuoteState = 'open' | 'accepted' | 'declined' | 'expired' | 'replaced' | 'closed';

export interface QuoteView extends QuotePrice {
  id: string;
  version: number;
  state: QuoteState;
  message: string;
  /** YYYY-MM-DD, included. */
  validUntil: string;
  createdAt: string;
  by: string;
  answeredAt: string | null;
  token: string;
}
/** What the link shows: nothing about the person, and no prices once they no longer count. */
export interface PublicQuote {
  state: QuoteState;
  business: string;
  reference: string;
  quote:
    | (QuotePrice & { version: number; eventType: CateringEventType; eventDate: string; venue: string; message: string; validUntil: string })
    | null;
}
