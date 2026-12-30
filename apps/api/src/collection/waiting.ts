const MINUTE = 60_000;

/** "Every 3 open orders add 5 minutes" (ADR 0036). */
export interface BusyRule {
  orders: number;
  minutes: number;
}
/** Open orders never add more than this: past it the kitchen should stop taking orders, not promise a time hours away. */
export const MOST_BUSY_MINUTES = 120;
/** Orders due further away than this, before or after now, don't keep the kitchen busy at the moment. */
export const BUSY_WINDOW_MINUTES = 120;
/** How long staff's extra time counts, so that nobody has to take it off again. */
export const EXTRA_TIME_LASTS_MINUTES = 60;

/** How long a new order takes now. */
export interface KitchenWait {
  /** In all, from ordering to ready. */
  minutes: number;
  openOrders: number;
  /** What staff added for a while. */
  extra: { minutes: number; until: string } | null;
}

export const busyMinutes = (rule: BusyRule | null, openOrders: number): number =>
  rule ? Math.min(MOST_BUSY_MINUTES, Math.floor(openOrders / rule.orders) * rule.minutes) : 0;

export const extraNow = (row: { extraMinutes: number; extraMinutesUntil: Date | null }, now: Date): KitchenWait['extra'] =>
  row.extraMinutes > 0 && row.extraMinutesUntil && row.extraMinutesUntil > now ? { minutes: row.extraMinutes, until: row.extraMinutesUntil.toISOString() } : null;

export const busyWindow = (now: Date) => ({
  gte: new Date(now.getTime() - BUSY_WINDOW_MINUTES * MINUTE),
  lte: new Date(now.getTime() + BUSY_WINDOW_MINUTES * MINUTE),
});
