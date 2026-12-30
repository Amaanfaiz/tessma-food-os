import { busyMinutes, extraNow } from './waiting.js';

describe('how long a new order takes', () => {
  it('goes up with every full group of open orders, and no further than two hours', () => {
    const rule = { orders: 3, minutes: 5 };
    expect([0, 2, 3, 5, 6, 9, 1000].map((n) => busyMinutes(rule, n))).toEqual([0, 0, 5, 5, 10, 15, 120]);
    expect(busyMinutes(null, 50)).toBe(0);
  });

  it('extra time ends by itself', () => {
    const until = new Date('2026-12-15T13:00:00Z');
    const row = { extraMinutes: 10, extraMinutesUntil: until };
    expect(extraNow(row, new Date('2026-12-15T12:59:00Z'))).toEqual({ minutes: 10, until: until.toISOString() });
    expect(extraNow(row, until)).toBeNull();
    expect(extraNow({ extraMinutes: 0, extraMinutesUntil: null }, until)).toBeNull();
  });
});
