import { z } from 'zod';
import { ukPostcode } from '../delivery/delivery.schemas.js';
import { basketSchema, shortText } from '../storefront/storefront.schemas.js';
import { TEST_TOKENS } from '../payments/payment-provider.js';
import { STRIPE_TOKEN } from '../payments/stripe-provider.js';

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
  /** Left out = collected. */
  delivery: z
    .strictObject({
      line1: z.string().trim().min(1, 'Enter your address.').max(120, 'Use 120 characters or fewer.'),
      line2: z.string().trim().max(120, 'Use 120 characters or fewer.').default(''),
      city: z.string().trim().min(1, 'Enter your town or city.').max(80, 'Use 80 characters or fewer.'),
      postcode: ukPostcode,
      driverNote: shortText(200).optional(),
    })
    .optional(),
  /** Left out = none. Sent but empty = they said there is one, and forgot to write it (ADR 0021). */
  allergies: shortText(200).pipe(z.string().min(1, 'Write what the allergy is.')).optional(),
  /** Packed only when asked for (ADR 0031): most people eat at home. */
  cutlerySets: z.int().min(0).max(20, 'At most 20 sets.').default(0),
  napkins: z.boolean().default(false),
  /** When the kitchen should have it ready. A delivery arrives after that (ADR 0019). */
  collectionAt: z.iso.datetime('Choose a time.'),
  /** The total the customer saw. If it is no longer right, nothing is ordered or charged. */
  expectedTotalPence: z.int().min(0),
  /** From Stripe's card form, or a simulated payment. Each provider refuses the other's. */
  paymentToken: z.union([z.enum(TEST_TOKENS), z.string().regex(STRIPE_TOKEN)], 'Choose how to pay.'),
});
export type CheckoutRequest = z.infer<typeof checkoutSchema>;
