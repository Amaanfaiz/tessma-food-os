import { z } from 'zod';
import { basketSchema } from '../storefront/storefront.schemas.js';
import { TEST_TOKENS } from '../payments/payment-provider.js';

/** Who to call. Also used by the catering form. */
export const customerName = z.string().trim().min(1, 'Enter your name.').max(80, 'Use 80 characters or fewer.');
export const ukPhone = z
  .string()
  .transform((p) => p.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^(?:\+44|0)\d{9,10}$/, 'Enter a UK phone number, like 07700 900123.'));

export const checkoutSchema = basketSchema.extend({
  /** Made once per checkout by the browser; a retry sends the same one. */
  idempotencyKey: z.uuid('Must be a UUID.'),
  customer: z.object({
    name: customerName,
    phone: ukPhone,
  }),
  collectionAt: z.iso.datetime('Choose a collection time.'),
  /** The total the customer saw. If it is no longer right, nothing is ordered or charged. */
  expectedTotalPence: z.int().min(0),
  paymentToken: z.enum(TEST_TOKENS, 'Choose a test payment.'),
});
export type CheckoutRequest = z.infer<typeof checkoutSchema>;
