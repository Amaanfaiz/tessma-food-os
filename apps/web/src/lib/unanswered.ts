import type { KitchenBoard, KitchenOrder } from "./order-types";

const MINUTE = 60_000;
/** The alarm for one order: at once, and again after one and two minutes. Then only the red warning stays (ADR 0037). */
export const ALARMS = 3;

/** New orders that somebody should have accepted by now. The whole kitchen's, whatever station a screen shows. */
export const unanswered = ({ orders, now }: Pick<KitchenBoard, "orders" | "now">): KitchenOrder[] => orders.filter((o) => isUnanswered(o, now));

/** By the server's clock: a tablet's own may be wrong. */
export const isUnanswered = ({ answerBy }: Pick<KitchenOrder, "answerBy">, now: string) => answerBy !== null && answerBy <= now;

/**
 * Is an alarm due, that this screen hasn't sounded yet? `sounded` keeps the last one of each order, and is changed.
 * Several orders at the same moment make one sound. One that a screen missed (it was off) isn't made up for later.
 */
export function alarmDue(board: Pick<KitchenBoard, "orders" | "now">, sounded: Map<string, number>): boolean {
  let due = false;
  for (const { id, answerBy } of unanswered(board)) {
    const alarm = Math.floor((Date.parse(board.now) - Date.parse(answerBy!)) / MINUTE) + 1;
    const key = `${id} ${answerBy}`; // given a later time, it starts again
    if (alarm > ALARMS || alarm <= (sounded.get(key) ?? 0)) continue;
    sounded.set(key, alarm);
    due = true;
  }
  return due;
}
