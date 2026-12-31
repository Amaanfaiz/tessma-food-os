import { Injectable } from '@nestjs/common';
import { ordersOffNow, ordersOffSelect, type OrdersOff } from '../collection/orders-off.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { kitchenMenu } from '../menu/kitchen-menu.js';
import type { Allergen, Diet, FoodPhoto, FoodPicture, Spice } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * What customers may see, without signing in. Read-only, and deliberately narrow:
 * - only active locations, active brands and active brand–location links;
 * - unavailable products ARE listed (shown as sold out, so the menu doesn't jump around),
 *   but unavailable options are not;
 * - categories without products are left out;
 * - no internal fields: no tenant ids, tax rate ids, sort orders or audit data.
 * The tenant is chosen by its public slug in the URL; anything inactive or unknown is "not found".
 */
export interface StorefrontBrandSummary {
  slug: string;
  name: string;
  description: string;
  primaryColor: string;
  /** Which of the web app's drawings to show, if any. */
  picture: FoodPicture | null;
  /** Which of the web app's photos to show, if any. */
  photo: FoodPhoto | null;
}
export interface StorefrontLocation {
  slug: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  /** Whether it is worth asking for a postcode (ADR 0018). */
  delivery: 'on' | 'paused' | 'none';
  /** Takes no new orders for now; its menus can still be read (ADR 0035). */
  ordersOff: OrdersOff | null;
  timeZone: string;
  brands: StorefrontBrandSummary[];
}
export interface StorefrontOption {
  id: string;
  name: string;
  priceDeltaPence: number;
}
export interface StorefrontOptionGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  options: StorefrontOption[];
}
export interface StorefrontProduct {
  id: string;
  name: string;
  description: string;
  pricePence: number;
  allergens: Allergen[];
  /** What the business has confirmed. Empty = not confirmed, so never read it as "no". */
  diets: Diet[];
  spice: Spice[];
  picture: FoodPicture | null;
  /** Which of the web app's photos to show, if any. */
  photo: FoodPhoto | null;
  isAvailable: boolean;
  optionGroups: StorefrontOptionGroup[];
}
export interface StorefrontMenu {
  brand: StorefrontBrandSummary;
  categories: { id: string; name: string; products: StorefrontProduct[] }[];
}
export interface StorefrontInfo {
  name: string;
  locations: StorefrontLocation[];
}

const brandSummary = { slug: true, name: true, description: true, primaryColor: true, picture: true, photo: true } as const;
const POPULAR = { days: 30, most: 8 };
const order = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];

@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** The business's name and every location currently taking orders, with its brands. */
  async getStorefront(tenantSlug: string): Promise<StorefrontInfo> {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true, name: true } });
    if (!tenant) throw ApiError.notFound('Shop');
    const locations = await this.prisma.location.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        slug: true,
        name: true,
        addressLine1: true,
        city: true,
        postcode: true,
        deliveryPaused: true,
        timeZone: true,
        ...ordersOffSelect,
        _count: { select: { deliveryAreas: true } },
        brands: {
          where: { isActive: true, brand: { isActive: true } },
          select: { brand: { select: brandSummary } },
          orderBy: { brand: { name: 'asc' } },
        },
      },
    });
    const now = this.clock.now();
    return {
      name: tenant.name,
      locations: locations.map(({ brands, deliveryPaused, ordersOff, ordersOffUntil, _count, ...l }) => ({
        ...l,
        ordersOff: ordersOffNow({ ordersOff, ordersOffUntil }, now),
        delivery: _count.deliveryAreas === 0 ? 'none' : deliveryPaused ? 'paused' : 'on',
        brands: brands.map((b) => b.brand),
      })),
    };
  }

  /** The dishes people order most at this kitchen, that can be ordered now. Only ids: how often is nobody else's business. */
  async getPopular(tenantSlug: string, locationSlug: string): Promise<string[]> {
    const location = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: { id: true, tenantId: true },
    });
    if (!location) throw ApiError.notFound('Location');
    const { tenantId, id: locationId } = location;
    const since = new Date(this.clock.now().getTime() - POPULAR.days * 24 * 60 * 60_000);
    const rows = await this.prisma.orderLine.groupBy({
      by: ['productId'],
      where: {
        tenantId,
        order: { tenantId, locationId, createdAt: { gte: since }, status: { notIn: ['pending_payment', 'cancelled'] } },
        product: { tenantId, isAvailable: true, soldOutAt: { none: { tenantId, locationId } }, brand: { isActive: true, locations: { some: { tenantId, locationId, isActive: true } } } },
      },
      _sum: { quantity: true },
      orderBy: [{ _sum: { quantity: 'desc' } }, { productId: 'asc' }],
      take: POPULAR.most,
    });
    return rows.map((r) => r.productId);
  }

  /** One brand's menu as sold at one location. */
  async getMenu(tenantSlug: string, locationSlug: string, brandSlug: string): Promise<StorefrontMenu> {
    const link = await this.prisma.brandLocation.findFirst({
      where: {
        isActive: true,
        tenant: { slug: tenantSlug },
        location: { slug: locationSlug, isActive: true },
        brand: { slug: brandSlug, isActive: true },
      },
      select: { tenantId: true, location: { select: { id: true, timeZone: true } }, brand: { select: { id: true, ...brandSummary } } },
    });
    if (!link) throw ApiError.notFound('Menu');
    const { id: brandId, ...brand } = link.brand;

    const categories = await this.prisma.category.findMany({
      where: { tenantId: link.tenantId, brandId, products: { some: {} } },
      orderBy: order,
      select: {
        id: true,
        name: true,
        products: {
          orderBy: order,
          select: {
            id: true,
            name: true,
            description: true,
            pricePence: true,
            allergens: true,
            diets: true,
            spice: true,
            picture: true,
            photo: true,
            isAvailable: true,
            modifierGroups: {
              orderBy: { sortOrder: 'asc' },
              select: {
                group: {
                  select: {
                    id: true,
                    name: true,
                    minSelect: true,
                    maxSelect: true,
                    modifiers: { where: { isAvailable: true }, orderBy: order, select: { id: true, name: true, priceDeltaPence: true, allergens: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const here = await kitchenMenu(this.prisma, { ...link.location, tenantId: link.tenantId }, this.clock.now(), { brandId });
    return {
      brand,
      categories: categories.map((c) => ({
        ...c,
        products: c.products.map(({ modifierGroups, ...p }) => ({
          ...here(p),
          optionGroups: modifierGroups.map(({ group: { modifiers, ...g } }) => ({ ...g, options: modifiers })),
        })),
      })),
    };
  }
}
