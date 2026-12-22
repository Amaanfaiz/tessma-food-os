import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time like 11:00.');
export const toMinute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const whole = (min: number, max: number) =>
  z.int('Enter a whole number.').min(min, `Enter ${min} to ${max}.`).max(max, `Enter ${min} to ${max}.`);

/** The whole setting at once. A weekday that is left out is closed. */
export const collectionSettingsSchema = z.object({
  leadMinutes: whole(0, 240),
  slotMinutes: whole(5, 120),
  daysAhead: whole(0, 14),
  /** Most orders for one collection time; null = no limit. Required, so leaving it out can't remove a limit by accident. */
  maxOrders: whole(1, 500).nullable(),
  hours: z
    .array(
      z
        .object({ weekday: z.int().min(1).max(7), opens: time, closes: time })
        .refine((h) => toMinute(h.opens) < toMinute(h.closes), { message: 'Closing must be after opening.', path: ['closes'] }),
    )
    .max(7)
    .refine((hours) => new Set(hours.map((h) => h.weekday)).size === hours.length, 'Each weekday only once.'),
});
export type CollectionSettings = z.infer<typeof collectionSettingsSchema>;
