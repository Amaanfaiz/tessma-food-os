/**
 * Which collection times a kitchen offers. Pure (the caller passes `now`), unit-tested.
 * Opening hours are local wall-clock minutes; slots are real instants, worked out in the
 * kitchen's own time zone so they stay right when the clocks change.
 */
export interface OpeningPeriod {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  opensMinute: number;
  closesMinute: number;
}

/** Different hours on one local date, instead of the weekday's. */
export interface SpecialPeriod {
  /** YYYY-MM-DD */
  date: string;
  /** null = closed all day. */
  period: { opensMinute: number; closesMinute: number } | null;
}

export interface CollectionRules {
  timeZone: string;
  /** Minutes the kitchen needs before the first possible collection. */
  leadMinutes: number;
  /** On top of that while it is busy (ADR 0036). Counts from now, not from opening: tomorrow is a new day. */
  busyMinutes: number;
  slotMinutes: number;
  /** 0 = today only, 1 = today and tomorrow, … */
  daysAhead: number;
  /** Most orders for one slot; null = no limit. */
  maxOrders: number | null;
  hours: OpeningPeriod[];
  specialDays: SpecialPeriod[];
}

export interface CollectionDay {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Start of each slot, ISO 8601 in UTC. */
  slots: string[];
}

const MINUTE = 60_000;

/** The wall clock in `timeZone` at `instant`, expressed as if it were UTC (easy to compare). */
function wallClock(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}

/** The kitchen's calendar date and minute of the day at `instant`. */
export function localTime(instant: Date, timeZone: string): { date: string; minute: number } {
  const wall = new Date(wallClock(Math.floor(instant.getTime() / 1000) * 1000, timeZone));
  return { date: wall.toISOString().slice(0, 10), minute: wall.getUTCHours() * 60 + wall.getUTCMinutes() };
}

/** The instant a wall-clock time happens, or null if the clocks skip it (spring forward). */
function toInstant(wall: number, timeZone: string): number | null {
  let guess = wall;
  for (let i = 0; i < 2; i++) guess = wall - (wallClock(guess, timeZone) - guess);
  return wallClock(guess, timeZone) === wall ? guess : null;
}

/** The instant of a local day (YYYY-MM-DD) and minute, or null if the clocks skip it. */
export function instantAt(day: string, minute: number, timeZone: string): Date | null {
  const instant = toInstant(Date.parse(`${day}T00:00:00Z`) + minute * MINUTE, timeZone);
  return instant === null ? null : new Date(instant);
}

/**
 * Days with at least one free slot, soonest first. The kitchen needs its lead time after the
 * order AND after opening, and the last slot starts before closing.
 */
export function collectionDays(rules: CollectionRules, now: Date): CollectionDay[] {
  const { timeZone, leadMinutes, busyMinutes, slotMinutes, daysAhead, hours, specialDays } = rules;
  const nowMs = now.getTime();
  const localNow = new Date(wallClock(Math.floor(nowMs / 1000) * 1000, timeZone));
  const days: CollectionDay[] = [];

  for (let ahead = 0; ahead <= daysAhead; ahead++) {
    const midnight = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate() + ahead);
    const day = new Date(midnight);
    const weekday = day.getUTCDay() === 0 ? 7 : day.getUTCDay();
    const date = day.toISOString().slice(0, 10);
    const special = specialDays.find((s) => s.date === date);
    const period = special ? special.period : hours.find((h) => h.weekday === weekday);
    if (!period) continue;

    const slots: string[] = [];
    for (let minute = period.opensMinute; minute < period.closesMinute; minute += slotMinutes) {
      if (minute < period.opensMinute + leadMinutes) continue;
      const instant = toInstant(midnight + minute * MINUTE, timeZone);
      if (instant === null || instant < nowMs + (leadMinutes + busyMinutes) * MINUTE) continue;
      slots.push(new Date(instant).toISOString());
    }
    if (slots.length > 0) days.push({ date, slots });
  }
  return days;
}

/** Orders already taken, by collection time. */
export interface TakenTime {
  collectionAt: Date;
  orders: number;
}

/**
 * Leaves out the slots that are full, and days with nothing left. A slot also counts orders that
 * fall inside it, so orders taken before the slot length was changed still use up the kitchen's time.
 */
export function withoutFullSlots(days: CollectionDay[], rules: CollectionRules, taken: TakenTime[]): CollectionDay[] {
  const { maxOrders, slotMinutes } = rules;
  if (maxOrders === null) return days;
  const isFree = (slot: string) => {
    const start = Date.parse(slot);
    const end = start + slotMinutes * MINUTE;
    const count = taken.reduce((n, t) => (t.collectionAt.getTime() >= start && t.collectionAt.getTime() < end ? n + t.orders : n), 0);
    return count < maxOrders;
  };
  return days.map((d) => ({ ...d, slots: d.slots.filter(isFree) })).filter((d) => d.slots.length > 0);
}

/** Is this exact instant one of the slots offered right now? */
export function isOfferedSlot(rules: CollectionRules, now: Date, collectionAt: Date): boolean {
  const iso = collectionAt.toISOString();
  return collectionDays(rules, now).some((d) => d.slots.includes(iso));
}
