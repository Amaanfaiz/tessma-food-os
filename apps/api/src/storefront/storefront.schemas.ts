import { z } from 'zod';
import { ukPostcode } from '../delivery/delivery.schemas.js';
import { uuid } from '../menu/menu.schemas.js';
import { MAX_QUANTITY } from './basket-pricing.js';

export const MAX_BASKET_LINES = 50;

export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Not a valid address.').max(60);

export const basketSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: uuid,
        optionIds: z.array(uuid).max(20).refine((ids) => new Set(ids).size === ids.length, 'Each option once only.'),
        quantity: z.int('Whole numbers only.').min(1).max(MAX_QUANTITY, `At most ${MAX_QUANTITY} of one item.`),
      }),
    )
    .max(MAX_BASKET_LINES, `At most ${MAX_BASKET_LINES} different items.`),
  /** Any text: one that isn't a code is answered with a problem to show, not an error. */
  discountCode: z.string().max(100, 'This code is too long.').trim().toUpperCase().optional(),
  /** Pay part of it with as many points as possible. Does nothing for a guest. */
  usePoints: z.boolean().default(false),
  /** Left out = collected. */
  delivery: z.object({ postcode: ukPostcode }).optional(),
});
export type BasketRequest = z.infer<typeof basketSchema>;
