import { z } from 'zod';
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
});
export type BasketRequest = z.infer<typeof basketSchema>;
