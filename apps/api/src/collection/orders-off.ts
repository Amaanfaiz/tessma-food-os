import type { Prisma } from '../generated/prisma/client.js';

/** A kitchen that takes no new online orders (ADR 0035). `until` null = until someone switches them on again. */
export interface OrdersOff {
  until: string | null;
}

export const ordersOffSelect = { ordersOff: true, ordersOffUntil: true } as const satisfies Prisma.LocationSelect;

/** null = taking orders. A pause that is over needs nobody to switch it back. */
export const ordersOffNow = (row: { ordersOff: boolean; ordersOffUntil: Date | null }, now: Date): OrdersOff | null =>
  !row.ordersOff || (row.ordersOffUntil && row.ordersOffUntil <= now) ? null : { until: row.ordersOffUntil?.toISOString() ?? null };
