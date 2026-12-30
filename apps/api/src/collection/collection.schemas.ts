import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time like 11:00.');
export const toMinute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const whole = (min: number, max: number) =>
  z.int('Enter a whole number.').min(min, `Enter ${min} to ${max}.`).max(max, `Enter ${min} to ${max}.`);

const period = { opens: time, closes: time };
const closesAfterOpening = (h: { opens: string; closes: string }) => toMinute(h.opens) < toMinute(h.closes);
const CLOSES_FIRST = { message: 'Closing must be after opening.', path: ['closes'] };

/** The whole setting at once. A weekday that is left out is closed. */
export const collectionSettingsSchema = z.object({
  leadMinutes: whole(0, 240),
  slotMinutes: whole(5, 120),
  daysAhead: whole(0, 14),
  /** Most orders for one collection time; null = no limit. Required, so leaving it out can't remove a limit by accident. */
  maxOrders: whole(1, 500).nullable(),
  /** Every so many open orders add so many minutes (ADR 0036); null = they don't. Required for the same reason. */
  busy: z.object({ orders: whole(1, 50), minutes: whole(1, 60) }).nullable(),
  hours: z
    .array(
      z
        .object({ weekday: z.int().min(1).max(7), ...period })
        .refine(closesAfterOpening, CLOSES_FIRST),
    )
    .max(7)
    .refine((hours) => new Set(hours.map((h) => h.weekday)).size === hours.length, 'Each weekday only once.'),
});
/** A calendar date, YYYY-MM-DD. */
export const calendarDate = z.iso.date('Enter a date.');

/** One date's hours; null = closed all day. Required, so leaving it out can't close a kitchen by accident. */
export const specialDaySchema = z.object({ hours: z.object(period).refine(closesAfterOpening, CLOSES_FIRST).nullable() });
export type SpecialDayInput = z.infer<typeof specialDaySchema>;
export interface SpecialDay extends SpecialDayInput {
  date: string;
  /** Orders already taken for that date outside its hours: somebody has to call these customers. */
  affectedOrders: number;
}

export type CollectionSettings = z.infer<typeof collectionSettingsSchema>;

/** Online orders on, or off for a while (ADR 0035). `minutes` null = until someone switches them on. Required, so nobody closes a kitchen for good by accident. */
export const onlineOrdersSchema = z.discriminatedUnion('on', [
  z.strictObject({ on: z.literal(true) }),
  z.strictObject({ on: z.literal(false), minutes: whole(5, 24 * 60).nullable() }),
]);
export type OnlineOrders = z.infer<typeof onlineOrdersSchema>;

/** Minutes that new orders take longer for the next hour (ADR 0036). 0 = none. */
export const extraTimeSchema = z.strictObject({ minutes: whole(0, 60) });
export type ExtraTime = z.infer<typeof extraTimeSchema>;
