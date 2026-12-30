import { describe, expect, it } from 'vitest';
import { collectionDays, isOfferedSlot, localTime, withoutFullSlots, type CollectionRules } from './collection-slots.js';

const everyDay = (opensMinute: number, closesMinute: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensMinute, closesMinute }));
const rules: CollectionRules = {
  timeZone: 'Europe/London',
  leadMinutes: 20,
  busyMinutes: 0,
  slotMinutes: 15,
  daysAhead: 0,
  maxOrders: null,
  hours: everyDay(11 * 60, 13 * 60),
  specialDays: [],
};
const times = (r: CollectionRules, now: string) => collectionDays(r, new Date(now)).map((d) => [d.date, d.slots.map((s) => s.slice(11, 16))]);

describe('collectionDays', () => {
  it('before opening: the first slot leaves the lead time after opening', () => {
    expect(times(rules, '2026-12-15T09:00:00Z')).toEqual([
      ['2026-12-15', ['11:30', '11:45', '12:00', '12:15', '12:30', '12:45']],
    ]);
  });

  it('while open: needs the lead time from now; exactly the lead time is enough', () => {
    expect(times(rules, '2026-12-15T12:10:00Z')).toEqual([['2026-12-15', ['12:30', '12:45']]]);
    expect(times(rules, '2026-12-15T12:10:01Z')).toEqual([['2026-12-15', ['12:45']]]);
  });

  it('after the last slot: nothing today, tomorrow if the kitchen allows it', () => {
    expect(times(rules, '2026-12-15T12:50:00Z')).toEqual([]);
    expect(times({ ...rules, daysAhead: 1 }, '2026-12-15T12:50:00Z').map(([date]) => date)).toEqual(['2026-12-16']);
  });

  it('skips closed weekdays, and no hours means no slots', () => {
    const closedTuesday = { ...rules, daysAhead: 1, hours: rules.hours.filter((h) => h.weekday !== 2) };
    expect(times(closedTuesday, '2026-12-15T09:00:00Z').map(([date]) => date)).toEqual(['2026-12-16']); // 15 Dec 2026 is a Tuesday
    expect(times({ ...rules, hours: [] }, '2026-12-15T09:00:00Z')).toEqual([]);
  });

  it('uses the kitchen’s clock: 11:00 in London is 10:00 UTC in summer', () => {
    expect(times(rules, '2026-07-01T08:00:00Z')[0][1]).toEqual(['10:30', '10:45', '11:00', '11:15', '11:30', '11:45']);
  });

  it('picks the local date, not the UTC date', () => {
    // 23:30 UTC on 30 June is already 00:30 on 1 July in London.
    expect(times(rules, '2026-06-30T23:30:00Z')[0][0]).toBe('2026-07-01');
  });

  it('leaves out times the clocks skip (29 March 2026, 01:00 → 02:00)', () => {
    const night = { ...rules, leadMinutes: 0, slotMinutes: 30, hours: everyDay(0, 180) };
    expect(times(night, '2026-03-28T23:59:00Z')).toEqual([]); // already past closing on the 28th
    expect(times(night, '2026-03-29T00:00:00Z')).toEqual([['2026-03-29', ['00:00', '00:30', '01:00', '01:30']]]);
  });

  it('isOfferedSlot accepts only exact offered slots', () => {
    const now = new Date('2026-12-15T09:00:00Z');
    expect(isOfferedSlot(rules, now, new Date('2026-12-15T11:30:00Z'))).toBe(true);
    expect(isOfferedSlot(rules, now, new Date('2026-12-15T11:31:00Z'))).toBe(false);
    expect(isOfferedSlot(rules, now, new Date('2026-12-15T11:15:00Z'))).toBe(false);
    expect(isOfferedSlot(rules, now, new Date('2026-12-16T11:30:00Z'))).toBe(false);
  });
});

describe('special days', () => {
  const at = (specialDays: CollectionRules['specialDays'], over: Partial<CollectionRules> = {}) =>
    times({ ...rules, slotMinutes: 60, daysAhead: 1, ...over, specialDays }, '2026-12-25T08:00:00Z');

  it('closed on that date only', () => {
    expect(at([{ date: '2026-12-25', period: null }])).toEqual([['2026-12-26', ['12:00']]]);
  });

  it('different hours replace the normal ones, also on a weekday that is normally closed', () => {
    const late = { date: '2026-12-25', period: { opensMinute: 16 * 60, closesMinute: 18 * 60 } };
    expect(at([late])).toEqual([['2026-12-25', ['17:00']], ['2026-12-26', ['12:00']]]);
    expect(at([late], { hours: [] })).toEqual([['2026-12-25', ['17:00']]]);
  });

  it("uses the kitchen's own date, not the UTC one", () => {
    // 23:30 UTC on 24 June is already 25 June in London (summer time).
    expect(localTime(new Date('2026-06-24T23:30:00Z'), 'Europe/London')).toEqual({ date: '2026-06-25', minute: 30 });
  });
});

describe('withoutFullSlots', () => {
  const at = (time: string) => `2026-12-15T${time}:00.000Z`;
  const days = [
    { date: '2026-12-15', slots: [at('12:00'), at('12:15')] },
    { date: '2026-12-16', slots: ['2026-12-16T12:00:00.000Z'] },
  ];
  const taken = (time: string, orders: number) => ({ collectionAt: new Date(at(time)), orders });
  const left = (maxOrders: number | null, ...t: ReturnType<typeof taken>[]) =>
    withoutFullSlots(days, { ...rules, maxOrders }, t).flatMap((d) => d.slots.map((s) => s.slice(8, 16)));

  it('keeps everything without a limit, or below it', () => {
    expect(left(null, taken('12:00', 99))).toHaveLength(3);
    expect(left(3, taken('12:00', 2))).toHaveLength(3);
  });

  it('leaves out a full slot, and a day with nothing left', () => {
    expect(left(2, taken('12:00', 2))).toEqual(['15T12:15', '16T12:00']);
    expect(withoutFullSlots(days, { ...rules, maxOrders: 1 }, [taken('12:00', 1), taken('12:15', 1)]).map((d) => d.date)).toEqual(['2026-12-16']);
  });

  it('counts orders inside the slot, taken when slots were shorter', () => {
    expect(left(2, taken('12:05', 1), taken('12:10', 1))).toEqual(['15T12:15', '16T12:00']);
  });
});
