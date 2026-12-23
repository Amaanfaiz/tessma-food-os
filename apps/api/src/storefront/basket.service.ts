import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { DiscountsService } from '../discounts/discounts.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { priceBasket, type CatalogueProduct, type PricedBasket } from './basket-pricing.js';
import type { BasketRequest } from './storefront.schemas.js';

/** A priced basket plus what checkout stores but customers never see. */
export interface BasketQuote {
  locationId: string;
  basket: PricedBasket;
  /** The discount that was taken off, if any. */
  discountId: string | null;
  /** Internal facts per product id. */
  products: Map<string, { brandId: string; vatRateBps: number; stationId: string | null }>;
}

/**
 * Re-prices a customer's basket for one kitchen. Read-only: nothing is stored (the basket lives in
 * the customer's browser, ADR 0004). A product counts as "on the menu here" only if its brand is
 * active and trading at this active location, in the same tenant.
 */
@Injectable()
export class BasketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discounts: DiscountsService,
    private readonly loyalty: LoyaltyService,
  ) {}

  async price(tenantSlug: string, locationSlug: string, request: BasketRequest, customerId: string | null): Promise<PricedBasket> {
    return (await this.quote(tenantSlug, locationSlug, request, customerId)).basket;
  }

  /** Checkout passes its transaction, so it stores exactly the prices it read there. */
  async quote(
    tenantSlug: string,
    locationSlug: string,
    { lines, discountCode, usePoints }: BasketRequest,
    /** Signed in, in this shop. */
    customerId: string | null,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<BasketQuote> {
    const location = await db.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: { id: true, tenantId: true, timeZone: true },
    });
    if (!location) throw ApiError.notFound('Kitchen');

    const productIds = [...new Set(lines.map((l) => l.productId))];
    const products = productIds.length
      ? await db.product.findMany({
          where: {
            id: { in: productIds },
            tenantId: location.tenantId,
            brand: { isActive: true, locations: { some: { locationId: location.id, isActive: true } } },
          },
          select: {
            id: true,
            name: true,
            pricePence: true,
            isAvailable: true,
            taxRate: { select: { rateBps: true } },
            brandId: true,
            brand: { select: { slug: true, name: true } },
            category: {
              select: { stations: { where: { locationId: location.id, station: { isActive: true } }, select: { stationId: true } } },
            },
            modifierGroups: {
              select: {
                group: {
                  select: {
                    id: true,
                    name: true,
                    minSelect: true,
                    maxSelect: true,
                    modifiers: { select: { id: true, name: true, priceDeltaPence: true, isAvailable: true } },
                  },
                },
              },
            },
          },
        })
      : [];

    const catalogue = new Map<string, CatalogueProduct>(
      products.map((p) => [
        p.id,
        {
          id: p.id,
          name: p.name,
          pricePence: p.pricePence,
          vatRateBps: p.taxRate.rateBps,
          isAvailable: p.isAvailable,
          brand: p.brand,
          groups: p.modifierGroups.map(({ group: { modifiers, ...g } }) => ({ ...g, options: modifiers })),
        },
      ]),
    );
    const entered = discountCode ? await this.discounts.find(location.tenantId, discountCode, location.timeZone, db) : null;
    const rewards = await this.loyalty.rewards(location.tenantId, customerId, location.timeZone, usePoints, db);
    const basket = priceBasket(lines, catalogue, entered, rewards);
    return {
      locationId: location.id,
      basket,
      discountId: basket.discountPence > 0 ? (entered?.id ?? null) : null,
      products: new Map(
        products.map((p) => [
          p.id,
          { brandId: p.brandId, vatRateBps: p.taxRate.rateBps, stationId: p.category.stations[0]?.stationId ?? null },
        ]),
      ),
    };
  }
}
