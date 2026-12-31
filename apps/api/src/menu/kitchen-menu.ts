import { localTime } from '../collection/collection-slots.js';
import type { Prisma } from '../generated/prisma/client.js';

export interface Kitchen {
  id: string;
  tenantId: string;
  timeZone: string;
}

/** Today on the kitchen's own calendar, as the database stores a date. */
export const kitchenDay = (now: Date, timeZone: string) => new Date(`${localTime(now, timeZone).date}T00:00:00Z`);

/**
 * What differs at one kitchen from the brand's own menu (ADR 0044). Every price a customer sees or
 * pays goes through here: the menus, the basket, the checkout, the till and the tables.
 */
export async function kitchenMenu(db: Prisma.TransactionClient, { id: locationId, tenantId, timeZone }: Kitchen, now: Date, product: Prisma.ProductWhereInput) {
  const mine = { tenantId, locationId, product: { ...product, tenantId } };
  // One after the other: inside a transaction there is only one connection.
  const soldOutRows = await db.kitchenSoldOut.findMany({ where: mine, select: { productId: true } });
  const prices = await db.kitchenPrice.findMany({
    where: { ...mine, status: 'approved', startsOn: { lte: kitchenDay(now, timeZone) } },
    orderBy: [{ startsOn: 'asc' }, { decidedAt: 'asc' }, { id: 'asc' }], // the last one counts
    select: { productId: true, pricePence: true },
  });
  const soldOut = new Set(soldOutRows.map((r) => r.productId));
  const own = new Map(prices.map((p) => [p.productId, p.pricePence]));
  /** The dish as it is here. A price of null went back to the brand's. */
  return <T extends { id: string; pricePence: number; isAvailable: boolean }>(dish: T): T => ({
    ...dish,
    pricePence: own.get(dish.id) ?? dish.pricePence,
    isAvailable: dish.isAvailable && !soldOut.has(dish.id),
  });
}
