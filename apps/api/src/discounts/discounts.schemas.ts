import { z } from 'zod';
import { calendarDate, toMinute } from '../collection/collection.schemas.js';
import type { DiscountKind } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';

export const CODE = /^[A-Z0-9]{3,20}$/;
const MAX_PENCE = 1_000_000; // £10,000

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time like 17:00.');

const settings = z.strictObject({
  kind: z.enum(['percent', 'amount'], 'Choose the kind of discount.'),
  /** percent: whole percent. amount: pence. */
  value: z.int('Enter a number.'),
  minSpendPence: z.int('Enter an amount like 15.00.').min(0, 'Enter an amount like 15.00.').max(MAX_PENCE, 'This amount is too high.'),
  firstDay: calendarDate,
  /** null = until it is switched off. */
  lastDay: calendarDate.nullable(),
  /** null = no limit. */
  maxUses: z.int('Enter 1 to 100000.').min(1, 'Enter 1 to 100000.').max(100_000, 'Enter 1 to 100000.').nullable(),
  /** How many orders each customer may use it for; they must be signed in. null = no limit. Required, so leaving it out can't remove a limit by accident. */
  maxUsesPerCustomer: z.int('Enter 1 to 100.').min(1, 'Enter 1 to 100.').max(100, 'Enter 1 to 100.').nullable(),
  /** The hours it works, by the kitchen's clock when ordering. null = all day. Required, so leaving it out can't remove a limit by accident. */
  hours: z.strictObject({ from: time, until: time }).nullable(),
  /** Where it works. Empty = at every kitchen. Required for the same reason. */
  locationIds: z.array(uuid).max(50).refine((ids) => new Set(ids).size === ids.length, 'List each kitchen once.'),
  isActive: z.boolean(),
});

function check(d: z.infer<typeof settings>, ctx: z.RefinementCtx): void {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (d.kind === 'percent' && (d.value < 1 || d.value > 99)) issue('value', 'Enter 1 to 99 percent.');
  if (d.kind === 'amount' && (d.value < 1 || d.value > MAX_PENCE)) issue('value', 'Enter an amount like 5.00.');
  // Otherwise an order could cost nothing, which a payment provider can't take.
  else if (d.kind === 'amount' && d.minSpendPence <= d.value) issue('minSpendPence', 'This must be more than the discount.');
  if (d.hours && toMinute(d.hours.from) >= toMinute(d.hours.until)) issue('hours', 'The end must be later than the start.');
  if (d.lastDay !== null && d.lastDay < d.firstDay) issue('lastDay', 'The last day can’t be before the first.');
}

export const updateDiscountSchema = settings.superRefine(check);
export type DiscountSettings = z.infer<typeof updateDiscountSchema>;

export const createDiscountSchema = settings
  .extend({ code: z.string().trim().toUpperCase().regex(CODE, 'Use 3 to 20 letters and digits, without spaces.') })
  .superRefine(check);
export type NewDiscount = z.infer<typeof createDiscountSchema>;

export interface DiscountView extends DiscountSettings {
  id: string;
  code: string;
  kind: DiscountKind;
  status: 'active' | 'off' | 'scheduled' | 'ended' | 'used_up';
  locationNames: string[];
  /** Paid orders that used it, and what it took off them together. */
  timesUsed: number;
  givenPence: number;
}
