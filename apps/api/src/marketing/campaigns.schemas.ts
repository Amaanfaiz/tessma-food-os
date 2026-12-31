import { z } from 'zod';
import { calendarDate } from '../collection/collection.schemas.js';
import type { CampaignStatus } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { messageSubject, messageText } from './marketing.schemas.js';

/** An offer to everyone who said yes (ADR 0038). */
export const campaignSchema = z.strictObject({
  /** Of the email. Also what staff see it by. */
  subject: messageSubject,
  text: messageText,
  /** Its terms are added to the message. null = news without a discount. */
  discountId: uuid.nullable(),
});
export type CampaignInput = z.infer<typeof campaignSchema>;

/** null = now. Otherwise a day and time by the kitchens' clock. Required, so nothing goes out at once by accident. */
export const releaseSchema = z.strictObject({
  at: z.strictObject({ day: calendarDate, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time like 17:00.') }).nullable(),
});
export type Release = z.infer<typeof releaseSchema>;

export interface CampaignSummary {
  id: string;
  subject: string;
  /** scheduled: planned, or being prepared. stopped: after some people already had it. */
  status: CampaignStatus;
  /** When it goes, or went. null = a draft. */
  sendAt: string | null;
  /** How many got it, once that is known. */
  recipients: number | null;
  code: string | null;
}
export interface CampaignView extends CampaignSummary {
  text: string;
  discountId: string | null;
  /** Who would get it now. */
  people: { email: number; sms: number };
  /** Its code doesn't work any more, so it can't go out. */
  problem: 'code_not_active' | null;
  example: { subject: string; body: string };
  /** What its code did so far, in all orders. */
  used: { orders: number; givenPence: number } | null;
}
