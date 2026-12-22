import { z } from 'zod';
import { calendarDate } from '../collection/collection.schemas.js';
import type { DiscountKind } from '../generated/prisma/enums.js';

export const CODE = /^[A-Z0-9]{3,20}$/;
const MAX_PENCE = 1_000_000; // £10,000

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
  isActive: z.boolean(),
});

function check(d: z.infer<typeof settings>, ctx: z.RefinementCtx): void {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (d.kind === 'percent' && (d.value < 1 || d.value > 99)) issue('value', 'Enter 1 to 99 percent.');
  if (d.kind === 'amount' && (d.value < 1 || d.value > MAX_PENCE)) issue('value', 'Enter an amount like 5.00.');
  // Otherwise an order could cost nothing, which a payment provider can't take.
  else if (d.kind === 'amount' && d.minSpendPence <= d.value) issue('minSpendPence', 'This must be more than the discount.');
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
  /** Paid orders that used it, and what it took off them together. */
  timesUsed: number;
  givenPence: number;
}
