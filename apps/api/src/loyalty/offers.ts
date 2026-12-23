import type { OfferKind } from '../generated/prisma/enums.js';
import type { LoyaltyRules } from './loyalty.schemas.js';

const DAY = 86_400_000;

/** Whether today (YYYY-MM-DD) is within so many days of the birthday, also across New Year. 29 February counts as 1 March in other years. */
export function isAroundBirthday({ day, month }: { day: number; month: number }, today: string, daysAround: number): boolean {
  const now = Date.parse(`${today}T00:00:00Z`);
  const year = Number(today.slice(0, 4));
  return [year - 1, year, year + 1].some((y) => Math.abs(Date.UTC(y, month - 1, day) - now) <= daysAround * DAY);
}

/** 1 = the next order gets the offer. */
export const ordersToGo = (ordersSoFar: number, every: number) => every - (ordersSoFar % every);

/**
 * The offer on the next order. They don't add up: the bigger one wins. If they are equal the birthday
 * is kept, because it can still be used tomorrow.
 */
export function bestOffer(
  rules: LoyaltyRules,
  customer: { ordersSoFar: number; birthday: { day: number; month: number } | null; birthdayUsed: boolean },
  today: string,
): { kind: OfferKind; percent: number } | null {
  const { birthday } = customer;
  const nth = ordersToGo(customer.ordersSoFar, rules.nthOrder) === 1 ? rules.nthOrderPercent : 0;
  const own = birthday && !customer.birthdayUsed && isAroundBirthday(birthday, today, rules.birthdayDaysAround) ? rules.birthdayPercent : 0;
  if (nth === 0 && own === 0) return null;
  return own > nth ? { kind: 'birthday', percent: own } : { kind: 'nth_order', percent: nth };
}
