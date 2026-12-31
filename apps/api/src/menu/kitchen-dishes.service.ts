import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { KitchenDish, KitchenDishes, ListDishes, PriceRequest } from './kitchen-dishes.schemas.js';
import { kitchenDay, kitchenMenu, type Kitchen } from './kitchen-menu.js';

const DAY = 24 * 60 * 60_000;
const dayText = (day: Date) => day.toISOString().slice(0, 10);
const byOrderThenName = [{ sortOrder: 'asc' as const }, { name: 'asc' as const }];
const dishSelect = { id: true, name: true, photo: true, pricePence: true, isAvailable: true } as const;
type DishRow = Prisma.ProductGetPayload<{ select: typeof dishSelect }>;

/** The dishes of one kitchen: sold out there, and its own prices, which an admin approves (ADR 0044). */
@Injectable()
export class KitchenDishesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async list({ tenantId, brandId: onlyBrand }: AuthContext, locationId: string, { brandId }: ListDishes): Promise<KitchenDishes> {
    const { name, ...kitchen } = await this.kitchen(this.prisma, tenantId, locationId);
    const links = await this.prisma.brandLocation.findMany({
      where: { tenantId, locationId, isActive: true, brand: { isActive: true, ...(onlyBrand && { id: onlyBrand }) } },
      select: { brand: { select: { id: true, name: true } } },
      orderBy: { brand: { name: 'asc' } },
    });
    const brands = links.map((l) => l.brand);
    const brand = brandId ? brands.find((b) => b.id === brandId) : brands[0];
    if (brandId && !brand) throw ApiError.notFound('Brand');
    if (!brand) return { kitchen: { id: locationId, name }, brands, brandId: null, categories: [] };
    const categories = await this.prisma.category.findMany({
      where: { tenantId, brandId: brand.id, products: { some: {} } },
      orderBy: byOrderThenName,
      select: { id: true, name: true, products: { orderBy: byOrderThenName, select: dishSelect } },
    });
    const toDish = await this.describe(this.prisma, kitchen, { brandId: brand.id });
    return {
      kitchen: { id: locationId, name },
      brands,
      brandId: brand.id,
      categories: categories.map(({ products, ...c }) => ({ ...c, dishes: products.map(toDish) })),
    };
  }

  setSoldOut(auth: AuthContext, locationId: string, productId: string, soldOut: boolean): Promise<KitchenDish> {
    const { tenantId } = auth;
    return this.change(auth, locationId, productId, async (tx) => {
      const key = { tenantId, locationId, productId };
      const { count } = soldOut
        ? await tx.kitchenSoldOut.createMany({ data: [{ ...key, since: this.clock.now() }], skipDuplicates: true })
        : await tx.kitchenSoldOut.deleteMany({ where: key });
      return count === 0 ? null : { action: soldOut ? 'product.sold_out_here' : 'product.back_here' };
    });
  }

  /** A manager's price waits for an admin. An admin's own needs nobody, and starts the next morning too. */
  askPrice(auth: AuthContext, locationId: string, productId: string, pricePence: number | null): Promise<KitchenDish> {
    const { tenantId, userId } = auth;
    const byAdmin = auth.role === 'admin';
    return this.change(auth, locationId, productId, async (tx, kitchen, dish) => {
      // What it is, or already will be from tomorrow.
      const coming = dish.next?.pricePence ?? dish.pricePence;
      if (coming === (pricePence ?? dish.brandPricePence)) {
        throw new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path: 'pricePence', message: 'That is already the price.' }]);
      }
      const now = this.clock.now();
      const key = { tenantId, locationId, productId };
      await tx.kitchenPrice.updateMany({ where: { ...key, status: 'pending' }, data: { status: 'withdrawn' } });
      const startsOn = this.nextMorning(now, kitchen);
      await tx.kitchenPrice.create({
        data: {
          ...key,
          pricePence,
          askedByUserId: userId,
          askedAt: now,
          ...(byAdmin && { status: 'approved', startsOn, decidedByUserId: userId, decidedAt: now }),
        },
      });
      return { action: byAdmin ? 'product.price_set_here' : 'product.price_asked', changes: { ...price(pricePence), ...(byAdmin && { startsOn: dayText(startsOn) }) } };
    });
  }

  withdrawPrice(auth: AuthContext, locationId: string, productId: string): Promise<KitchenDish> {
    return this.change(auth, locationId, productId, async (tx) => {
      const { count } = await tx.kitchenPrice.updateMany({ where: { tenantId: auth.tenantId, locationId, productId, status: 'pending' }, data: { status: 'withdrawn' } });
      if (count === 0) throw ApiError.conflict('An admin has already answered. Look at the price again.');
      return { action: 'product.price_withdrawn' };
    });
  }

  /** Oldest first: whoever waits longest. */
  async requests(tenantId: string, most?: number): Promise<PriceRequest[]> {
    const rows = await this.prisma.kitchenPrice.findMany({
      where: { tenantId, status: 'pending' },
      orderBy: [{ askedAt: 'asc' }, { id: 'asc' }],
      take: most,
      select: {
        id: true,
        pricePence: true,
        askedAt: true,
        askedBy: { select: { name: true } },
        location: { select: { id: true, name: true, timeZone: true } },
        product: { select: { ...dishSelect, brand: { select: { name: true } } } },
      },
    });
    const now = this.clock.now();
    const kitchens = new Map(rows.map((r) => [r.location.id, { ...r.location, tenantId }]));
    const at = new Map(
      await Promise.all(
        [...kitchens.values()].map(async (k) => [k.id, await kitchenMenu(this.prisma, k, now, { id: { in: rows.filter((r) => r.location.id === k.id).map((r) => r.product.id) } })] as const),
      ),
    );
    return rows.map(({ location, product, askedBy, askedAt, ...r }) => ({
      ...r,
      dish: product.name,
      brand: product.brand.name,
      kitchen: { id: location.id, name: location.name },
      nowPence: at.get(location.id)?.(product).pricePence ?? product.pricePence,
      brandPricePence: product.pricePence,
      by: askedBy.name,
      at: askedAt.toISOString(),
      startsOn: dayText(this.nextMorning(now, location)),
    }));
  }

  async decide(auth: AuthContext, requestId: string, approve: boolean): Promise<{ startsOn: string | null }> {
    const { tenantId, userId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.kitchenPrice.findFirst({
        where: { tenantId, id: requestId },
        select: { productId: true, pricePence: true, location: { select: { name: true, timeZone: true } } },
      });
      if (!request) throw ApiError.notFound('Price request');
      const now = this.clock.now();
      const startsOn = approve ? this.nextMorning(now, request.location) : null;
      // Only while it is open: taken back, or answered by another admin, stays as it is.
      const { count } = await tx.kitchenPrice.updateMany({
        where: { tenantId, id: requestId, status: 'pending' },
        data: { status: approve ? 'approved' : 'declined', startsOn, decidedByUserId: userId, decidedAt: now },
      });
      if (count === 0) throw ApiError.conflict('This request is no longer open: it was answered or taken back.');
      await this.record(tx, auth, request.productId, approve ? 'product.price_approved' : 'product.price_declined', {
        ...price(request.pricePence),
        ...(startsOn && { startsOn: dayText(startsOn) }),
        kitchen: request.location.name,
      });
      return { startsOn: startsOn && dayText(startsOn) };
    });
  }

  /** The kitchen's next calendar day, so a price never changes while it is open (it closes by midnight). */
  private nextMorning(now: Date, { timeZone }: { timeZone: string }): Date {
    return new Date(kitchenDay(now, timeZone).getTime() + DAY);
  }

  private async kitchen(db: Prisma.TransactionClient, tenantId: string, locationId: string): Promise<Kitchen & { name: string }> {
    const location = await db.location.findFirst({ where: { tenantId, id: locationId }, select: { id: true, name: true, timeZone: true } });
    if (!location) throw ApiError.notFound('Location');
    return { ...location, tenantId };
  }

  /** Everything the page says about a dish, for the dishes that match. */
  private async describe(db: Prisma.TransactionClient, kitchen: Kitchen, product: Prisma.ProductWhereInput): Promise<(dish: DishRow) => KitchenDish> {
    const now = this.clock.now();
    const { tenantId, id: locationId, timeZone } = kitchen;
    const here = await kitchenMenu(db, kitchen, now, product);
    const mine = { tenantId, locationId, product: { ...product, tenantId } };
    const coming = await db.kitchenPrice.findMany({
      where: { ...mine, status: 'approved', startsOn: { gt: kitchenDay(now, timeZone) } },
      orderBy: [{ startsOn: 'asc' }, { decidedAt: 'asc' }, { id: 'asc' }],
      select: { productId: true, pricePence: true, startsOn: true },
    });
    const newest = await db.kitchenPrice.findMany({
      where: { ...mine, status: { not: 'withdrawn' } },
      orderBy: [{ askedAt: 'asc' }, { id: 'asc' }],
      select: { productId: true, pricePence: true, status: true, askedBy: { select: { name: true } } },
    });
    const next = new Map(coming.map((c) => [c.productId, c]));
    const last = new Map(newest.map((n) => [n.productId, n])); // a pending one is always the newest
    return ({ id, name, photo, pricePence: brandPricePence, isAvailable }) => {
      const today = here({ id, pricePence: brandPricePence, isAvailable });
      const soon = next.get(id);
      const latest = last.get(id);
      return {
        id,
        name,
        photo,
        pricePence: today.pricePence,
        brandPricePence,
        soldOut: isAvailable && !today.isAvailable,
        soldOutEverywhere: !isAvailable,
        next: soon?.startsOn ? { pricePence: soon.pricePence ?? brandPricePence, startsOn: dayText(soon.startsOn) } : null,
        asked: latest?.status === 'pending' ? { pricePence: latest.pricePence, by: latest.askedBy.name } : null,
        declined: latest?.status === 'declined' ? { pricePence: latest.pricePence } : null,
      };
    };
  }

  /** One dish, only if its brand trades at this kitchen. Of two people asking at the same moment, the database lets one through. */
  private change(
    auth: AuthContext,
    locationId: string,
    productId: string,
    work: (tx: Prisma.TransactionClient, kitchen: Kitchen, dish: KitchenDish) => Promise<{ action: string; changes?: Prisma.InputJsonObject } | null>,
  ): Promise<KitchenDish> {
    const { tenantId, brandId } = auth;
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const { name: kitchenName, ...kitchen } = await this.kitchen(tx, tenantId, locationId);
          const row = await tx.product.findFirst({
            where: { tenantId, id: productId, ...(brandId && { brandId }), brand: { locations: { some: { tenantId, locationId, isActive: true } } } },
            select: dishSelect,
          });
          if (!row) throw ApiError.notFound('Dish');
          const read = async () => (await this.describe(tx, kitchen, { id: productId }))(row);
          const event = await work(tx, kitchen, await read());
          if (event) await this.record(tx, auth, productId, event.action, { ...event.changes, kitchen: kitchenName });
          return read();
        }),
      { notFound: 'Dish', conflict: 'Someone else just asked for a price. Look at it again.' },
    );
  }

  private record(tx: Prisma.TransactionClient, auth: AuthContext, productId: string, action: string, changes: Prisma.InputJsonObject) {
    return this.audit.record({ tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType: 'product', entityId: productId, changes }, tx);
  }
}

/** For the activity log. */
const price = (pricePence: number | null) => (pricePence === null ? { price: 'Same as the brand' } : { pricePence });
