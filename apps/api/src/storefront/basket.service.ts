import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { priceBasket, type CatalogueProduct, type PricedBasket } from './basket-pricing.js';
import type { BasketRequest } from './storefront.schemas.js';

/**
 * Re-prices a customer's basket for one kitchen. Read-only: nothing is stored (the basket lives in
 * the customer's browser, ADR 0004). A product counts as "on the menu here" only if its brand is
 * active and trading at this active location, in the same tenant.
 */
@Injectable()
export class BasketService {
  constructor(private readonly prisma: PrismaService) {}

  async price(tenantSlug: string, locationSlug: string, { lines }: BasketRequest): Promise<PricedBasket> {
    const location = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: { id: true, tenantId: true },
    });
    if (!location) throw ApiError.notFound('Kitchen');

    const productIds = [...new Set(lines.map((l) => l.productId))];
    const products = productIds.length
      ? await this.prisma.product.findMany({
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
            brand: { select: { slug: true, name: true } },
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
    return priceBasket(lines, catalogue);
  }
}
