import { z } from 'zod';
import { ukPhone } from '../checkout/checkout.schemas.js';
import { TILL_METHODS } from '../payments/till-payment.js';
import type { StorefrontMenu } from '../storefront/storefront.service.js';
import { basketSchema, shortText } from '../storefront/storefront.schemas.js';

const payNow = z.enum(TILL_METHODS, 'Choose cash or card.');

/** What every order taken by staff has. */
export const tillLines = {
  /** Made once per order by the till; a retry sends the same one. */
  idempotencyKey: z.uuid('Must be a UUID.'),
  lines: basketSchema.shape.lines.min(1, 'Add a dish first.'),
  /** Left out = none. Sent but empty = there is one, and it wasn't written down (ADR 0021). */
  allergies: shortText(200).pipe(z.string().min(1, 'Write what the allergy is.')).optional(),
  /** The total the customer was told. If it is no longer right, nothing is ordered. */
  expectedTotalPence: z.int().min(0),
};
/** To call out when it is ready. */
const optionalName = shortText(80).optional();

export const tillOrderSchema = z.discriminatedUnion(
  'kind',
  [
    z.strictObject({ ...tillLines, kind: z.literal('eat_in'), table: shortText(10).pipe(z.string().min(1, 'Enter the table number.')), name: optionalName, payment: payNow }),
    z.strictObject({ ...tillLines, kind: z.literal('takeaway'), name: optionalName, payment: payNow }),
    z.strictObject({ ...tillLines, kind: z.literal('phone'), name: shortText(80).pipe(z.string().min(1, 'Enter the customer’s name.')), phone: ukPhone, payment: z.enum([...TILL_METHODS, 'later'], 'Choose how it is paid.') }),
  ],
  'Choose eat in, takeaway or phone.',
);
export type TillOrder = z.infer<typeof tillOrderSchema>;
/** One round for guests who pay at the end (ADR 0028). Made by the tables' own route, never sent to the till's. */
export type TableOrder = z.infer<z.ZodObject<typeof tillLines>> & { kind: 'table'; tableId: string; billId: string | null; payment: 'later' };

export interface TillMenu {
  location: { id: string; name: string };
  /** The same menus that customers see, sold-out dishes included. */
  menus: StorefrontMenu[];
}
export interface TillReceipt {
  id: string;
  /** Short code to call out. */
  reference: string;
  totalPence: number;
}
