import { z } from 'zod';
import { uuid } from '../organisation/organisation.schemas.js';

/** Today, or whole weeks, so a period and the one before it have the same weekdays. */
const PERIODS = ['1', '7', '28', '91'] as const;

export const salesReportSchema = z.strictObject({
  days: z.enum(PERIODS, 'Choose 1, 7, 28 or 91 days.').default('7').transform(Number),
  locationId: uuid.optional(),
});
export type SalesReportQuery = z.infer<typeof salesReportSchema>;

export interface SalesTotals {
  orders: number;
  /** What customers paid, VAT included. For a brand manager only for their brand's dishes, here and below. */
  salesPence: number;
  vatPence: number;
  /** What discount codes, loyalty offers and points took off. Already left out of salesPence. */
  discountPence: number;
  /** Delivery fees. Part of salesPence, but of no brand or dish. */
  deliveryPence: number;
}
export interface SalesReport {
  /** First and last day, YYYY-MM-DD on the kitchen's calendar. The last one is today. */
  from: string;
  to: string;
  totals: SalesTotals;
  /** The days just before, or for one day the same weekday last week. Up to the same time of day, as today isn't over. */
  previous: SalesTotals;
  /** Every day of the period, also those without sales. */
  days: { date: string; orders: number; salesPence: number }[];
  /** Best first. An order with dishes from two brands counts as one order for each. */
  brands: { id: string; name: string; orders: number; salesPence: number }[];
  locations: { id: string; name: string; orders: number; salesPence: number }[];
  /** The ten that brought in the most. */
  products: { id: string; name: string; brandName: string; quantity: number; salesPence: number }[];
}
