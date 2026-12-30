import { slotTime } from "./collection-text";
import type { KitchenWait } from "./order-types";

const MINUTE = 60_000;
const STEP = 10;
/** The API refuses more. */
const MOST = 240;

/** The next three times to choose for an order, ten minutes apart, counted from what the customer was told first. */
export function laterTimes({ collectionAt, promisedAt }: { collectionAt: string; promisedAt: string }, now: string): { minutes: number; at: string }[] {
  const first = Date.parse(promisedAt);
  const after = Math.max(Date.parse(collectionAt), Date.parse(now));
  const times = [];
  for (let minutes = STEP; minutes <= MOST && times.length < 3; minutes += STEP) {
    const at = first + minutes * MINUTE;
    if (at > after) times.push({ minutes, at: new Date(at).toISOString() });
  }
  return times;
}

/** "A new order takes about 35 minutes, 10 of them added until 19:20." */
export const waitText = ({ minutes, extra }: KitchenWait, timeZone: string) =>
  `A new order takes about ${minutes} minutes${extra ? `, with ${extra.minutes} added until ${slotTime(extra.until, timeZone)}` : ""}.`;
