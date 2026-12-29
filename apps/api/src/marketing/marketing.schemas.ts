import { z } from 'zod';
import { MarketingKind, type OfferChannel } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';

export const marketingKind = z.enum(MarketingKind);

/** In this order: someone with two reasons for a message gets the first. */
export const KINDS = ['birthday', 'welcome', 'away'] as const satisfies readonly MarketingKind[];
/** What `days` may be. welcome: after joining. birthday: before it. away: without an order. */
export const DAYS: Record<MarketingKind, { min: number; max: number }> = { welcome: { min: 0, max: 14 }, birthday: { min: 0, max: 14 }, away: { min: 14, max: 180 } };

export const MARKETING_LIMITS = {
  /** At most one message per customer in so many days. A birthday doesn't wait for another day, so it doesn't count this. */
  oneInDays: 7,
  /** So long after the right day a welcome still makes sense. Switching it on never writes to everyone who ever joined. */
  welcomeLateDays: 7,
  /** Someone who left longer ago than this is left alone. */
  awayUntilDays: 365,
} as const;

const words = (max: number) => z.string().trim().min(1, 'Write something here.').max(max, `Use ${max} characters or fewer.`);

export const marketingRuleSchema = z.strictObject({
  isActive: z.boolean(),
  days: z.int('Enter a whole number of days.'),
  /** Of the email. */
  subject: words(80).refine((s) => !/[\r\n]/.test(s), 'Use one line.'),
  text: words(300),
  /** The code that {code} stands for. */
  discountId: uuid.nullable(),
});
export type MarketingRuleInput = z.infer<typeof marketingRuleSchema>;

export const listMessagesSchema = z.strictObject({ cursor: uuid.optional(), limit: z.coerce.number().int().min(1).max(100).default(20) });
export type ListMessages = z.infer<typeof listMessagesSchema>;

/** What the forms start with. Nothing happens until an admin switches one on. */
export const SUGGESTED: Record<MarketingKind, MarketingRuleInput> = {
  welcome: { isActive: false, days: 0, subject: 'Welcome to {business}', text: 'Hi {name}, thanks for joining {business}! Our menus are waiting. What will you try first?', discountId: null },
  birthday: { isActive: false, days: 1, subject: 'Happy birthday, {name}!', text: 'Happy birthday, {name}! Sign in when you order and enjoy {percent}% off around your birthday, from all of us at {business}.', discountId: null },
  away: { isActive: false, days: 60, subject: 'We miss you, {name}', text: 'Hi {name}, it has been a while. Your favourites at {business} are still on the menu. Fancy something tonight?', discountId: null },
};

/** Why a message that is on isn't prepared. */
export type RuleProblem = 'code_not_active' | 'no_birthday_offer';

export interface MarketingRuleView extends MarketingRuleInput {
  kind: MarketingKind;
  daysRange: { min: number; max: number };
  problem: RuleProblem | null;
  /** Customers who would get it now, whether or not it is on. */
  dueNow: number;
  /** How many were prepared so far. */
  prepared: number;
  example: { subject: string; body: string };
}
export interface MarketingView {
  rules: MarketingRuleView[];
  limits: typeof MARKETING_LIMITS;
}
export interface PreparedPage {
  messages: {
    id: string;
    kind: MarketingKind;
    channel: OfferChannel;
    at: string;
    /** null for a birthday message, and so are its words: staff never see whose birthday it is (ADR 0023). */
    customer: { id: string; name: string } | null;
    subject: string | null;
    body: string | null;
  }[];
  nextCursor: string | null;
}
