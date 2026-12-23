import { z } from 'zod';
import { AREA_CODE, FULL_POSTCODE, tidyCode, tidyPostcode } from './delivery-postcode.js';

const money = (max: number, message: string) => z.int(message).min(0, message).max(max, message);
const FEE = 'Enter an amount from 0.00 to 50.00.';
const MINIMUM = 'Enter an amount from 0.00 to 500.00.';
const MINUTES = 'Enter 5 to 240.';
const minutes = z.int(MINUTES).min(5, MINUTES).max(240, MINUTES);

/** The whole area at once. */
export const deliveryAreaSchema = z
  .strictObject({
    name: z.string().trim().min(1, 'Enter a name.').max(60, 'Use 60 characters or fewer.'),
    postcodes: z
      .array(z.string().max(20, 'Use codes like WA14 or WA14 1.').transform(tidyCode).refine((c) => AREA_CODE.test(c), 'Use codes like WA14 or WA14 1.'))
      .min(1, 'Enter at least one postcode area.')
      .max(50, 'Use 50 or fewer.')
      .transform((codes) => [...new Set(codes)]),
    feePence: money(5000, FEE),
    minOrderPence: money(50_000, MINIMUM),
    minMinutes: minutes,
    maxMinutes: minutes,
  })
  .refine((a) => a.minMinutes <= a.maxMinutes, { message: 'This must be at least the shortest time.', path: ['maxMinutes'] });
export const deliveryPauseSchema = z.strictObject({ paused: z.boolean() });
export const ukPostcode = z
  .string('Enter a postcode.')
  .max(20, 'Enter a whole UK postcode, like WA14 1AB.')
  .refine((p) => FULL_POSTCODE.test(tidyCode(p)), 'Enter a whole UK postcode, like WA14 1AB.')
  .transform(tidyPostcode);
export const deliveryCheckSchema = z.strictObject({ postcode: ukPostcode });

export type DeliveryAreaInput = z.infer<typeof deliveryAreaSchema>;
export type DeliveryPause = z.infer<typeof deliveryPauseSchema>;
export type DeliveryCheck = z.infer<typeof deliveryCheckSchema>;
export interface DeliverySettings {
  paused: boolean;
  /** Cheapest first. */
  areas: (DeliveryAreaInput & { id: string })[];
}
/** What a customer is told about their postcode. `no_delivery`: this kitchen has no areas at all. */
export type DeliveryAnswer =
  | { postcode: string; delivers: true; feePence: number; minOrderPence: number; minMinutes: number; maxMinutes: number }
  | { postcode: string; delivers: false; reason: 'outside' | 'paused' | 'no_delivery' };
