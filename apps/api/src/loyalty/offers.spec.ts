import { describe, expect, it } from 'vitest';
import { SUGGESTED } from './loyalty.schemas.js';
import { bestOffer, isAroundBirthday, ordersToGo } from './offers.js';

describe('loyalty offers', () => {
  it('finds a birthday a day either side, also across New Year and in a leap year', () => {
    const near = (day: number, month: number, today: string, around = 1) => isAroundBirthday({ day, month }, today, around);
    expect(['2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06', '2026-06-07'].map((d) => near(5, 6, d))).toEqual([false, true, true, true, false]);
    expect(near(1, 1, '2026-12-31')).toBe(true);
    expect(near(31, 12, '2027-01-01')).toBe(true);
    expect(near(31, 12, '2027-01-02')).toBe(false);
    expect(near(29, 2, '2027-03-01', 0)).toBe(true);
    expect(near(29, 2, '2028-02-29', 0)).toBe(true);
    expect(near(29, 2, '2028-03-01', 0)).toBe(false);
  });

  it('counts down to every fifth order', () => {
    expect([0, 1, 3, 4, 5, 9, 10].map((n) => ordersToGo(n, 5))).toEqual([5, 4, 2, 1, 5, 1, 5]);
  });

  it('gives the bigger offer, never both', () => {
    const birthday = { day: 5, month: 6 };
    const offer = (ordersSoFar: number, over: object = {}, rules: object = {}) =>
      bestOffer({ ...SUGGESTED, ...rules }, { ordersSoFar, birthday, birthdayUsed: false, ...over }, '2026-06-05');
    expect(offer(0)).toEqual({ kind: 'birthday', percent: 10 });
    expect(offer(4)).toEqual({ kind: 'birthday', percent: 10 });
    expect(offer(4, { birthdayUsed: true })).toEqual({ kind: 'nth_order', percent: 5 });
    expect(offer(4, { birthday: null })).toEqual({ kind: 'nth_order', percent: 5 });
    expect(offer(4, {}, { nthOrderPercent: 10 })).toEqual({ kind: 'nth_order', percent: 10 }); // keeps the birthday for later
    expect(offer(0, { birthdayUsed: true })).toBeNull();
    expect(offer(4, {}, { nthOrderPercent: 0, birthdayPercent: 0 })).toBeNull();
  });
});
