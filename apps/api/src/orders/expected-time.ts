import type { OrderStatus } from '../generated/prisma/enums.js';

const MINUTE = 60_000;
/** A late order gets a new time in steps, so it doesn't change every minute. */
const STEP = 10 * MINUTE;
/** After this many new times we stop guessing. */
const MOST_STEPS = 3;

export interface ExpectedTime {
  from: string;
  until: string;
  /** No time any more that we can stand for. */
  late: boolean;
  /** What we said first, if that has changed. */
  was: { from: string; until: string } | null;
}

interface Order {
  status: OrderStatus;
  collectionAt: Date;
  /** The first promise, if staff gave it another time. */
  promisedAt: Date | null;
  /** Of a delivery. */
  arrival: { from: string; until: string } | null;
  /** When the kitchen finished, once it has. */
  readyAt: string | null;
}

/**
 * When an order should be ready, or arrive (ADR 0036). A promise stays until the kitchen misses it: then it gets a new time,
 * ten minutes later each time, and after half an hour none. null = it is there, or it never will be.
 */
export function expectedTime({ status, collectionAt, promisedAt, arrival, readyAt }: Order, now: Date): ExpectedTime | null {
  const cooking = status === 'placed' || status === 'accepted' || status === 'preparing';
  if (!cooking && !(arrival && (status === 'ready' || status === 'out_for_delivery'))) return null;
  const due = collectionAt.getTime();
  const end = cooking ? now.getTime() : readyAt ? Date.parse(readyAt) : due;
  const steps = Math.max(0, Math.ceil((end - due) / STEP));
  const lost = cooking && steps > MOST_STEPS;
  const behind = lost ? 0 : steps * STEP;
  const planned = arrival ?? { from: collectionAt.toISOString(), until: collectionAt.toISOString() };
  const move = (by: number) => ({ from: new Date(Date.parse(planned.from) + by).toISOString(), until: new Date(Date.parse(planned.until) + by).toISOString() });
  const time = move(behind);
  return {
    ...time,
    late: lost || (!cooking && now.getTime() > Date.parse(time.until)),
    was: promisedAt || steps > 0 ? move(promisedAt ? promisedAt.getTime() - due : 0) : null,
  };
}
