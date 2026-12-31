import { z } from 'zod';
import type { FoodPhoto } from '../generated/prisma/enums.js';
import { MAX_PRICE_PENCE, pence, uuid } from './menu.schemas.js';

export const listDishesSchema = z.strictObject({ brandId: uuid.optional() });
export type ListDishes = z.infer<typeof listDishesSchema>;
export const soldOutSchema = z.strictObject({ soldOut: z.boolean() });
export type SoldOut = z.infer<typeof soldOutSchema>;
/** null = the brand's own price again. Required, so leaving it out changes nothing by accident. */
export const askPriceSchema = z.strictObject({ pricePence: pence(MAX_PRICE_PENCE).nullable() });
export type AskPrice = z.infer<typeof askPriceSchema>;
export const decidePriceSchema = z.strictObject({ approve: z.boolean() });
export type DecidePrice = z.infer<typeof decidePriceSchema>;

export interface KitchenDish {
  id: string;
  name: string;
  photo: FoodPhoto | null;
  /** What customers pay here now. */
  pricePence: number;
  /** What the brand asks where a kitchen has no price of its own. */
  brandPricePence: number;
  /** Sold out in this kitchen. */
  soldOut: boolean;
  /** An admin took it off in every kitchen. */
  soldOutEverywhere: boolean;
  /** Approved, but not started. `pricePence` is what it will be. */
  next: { pricePence: number; startsOn: string } | null;
  /** Waits for an admin. `pricePence` null = the brand's price again. */
  asked: { pricePence: number | null; by: string } | null;
  /** The newest answer was no. */
  declined: { pricePence: number | null } | null;
}
export interface KitchenDishes {
  kitchen: { id: string; name: string };
  brands: { id: string; name: string }[];
  /** The brand these dishes are of; null when no brand trades here. */
  brandId: string | null;
  categories: { id: string; name: string; dishes: KitchenDish[] }[];
}
export interface PriceRequest {
  id: string;
  dish: string;
  brand: string;
  kitchen: { id: string; name: string };
  /** What customers pay there now. */
  nowPence: number;
  brandPricePence: number;
  /** null = the brand's price again. */
  pricePence: number | null;
  by: string;
  at: string;
  /** The day it would start if someone says yes now. */
  startsOn: string;
}
