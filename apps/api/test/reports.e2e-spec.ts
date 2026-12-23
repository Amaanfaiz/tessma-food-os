import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { OrderStatus } from '../src/generated/prisma/enums.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import type { SalesReport } from '../src/reports/reports.schemas.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-07-15T14:00:00Z'); // a Wednesday, 15:00 in London (summer time)

describe('sales report (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  let south: string;
  let burger: Dish;
  let wings: Dish;

  type Dish = { id: string; brandId: string; name: string; pricePence: number };
  type Item = [dish: Dish, quantity: number];
  const addDish = async (t: Tenant, brand: number, name: string, pricePence: number): Promise<Dish> => {
    const tenantId = t.tenant.id;
    const brandId = t.brands[brand].id;
    const rate = await prisma.taxRate.create({ data: { tenantId, name: `Rate for ${name}`, rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: `${name} category` } });
    return prisma.product.create({
      data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] },
      select: { id: true, brandId: true, name: true, pricePence: true },
    });
  };
  const sell = async (at: string, items: Item[], over: { t?: Tenant; status?: OrderStatus; locationId?: string } = {}) => {
    const { t = a, status = 'completed', locationId = t.location.id } = over;
    const tenantId = t.tenant.id;
    const totalPence = items.reduce((n, [dish, quantity]) => n + dish.pricePence * quantity, 0);
    const order = await prisma.order.create({
      data: {
        tenantId,
        locationId,
        status,
        customerName: 'Test Customer',
        customerPhone: '07700900123',
        collectionAt: new Date(at),
        createdAt: new Date(at),
        subtotalPence: totalPence,
        vatPence: 100,
        totalPence,
        idempotencyKey: randomUUID(),
        requestHash: '0'.repeat(64),
      },
    });
    await prisma.orderLine.createMany({
      data: items.map(([dish, quantity]) => ({
        tenantId,
        orderId: order.id,
        brandId: dish.brandId,
        productId: dish.id,
        productName: dish.name,
        unitPricePence: dish.pricePence,
        quantity,
        vatRateBps: 2000,
        lineTotalPence: dish.pricePence * quantity,
      })),
    });
  };
  const get = (token: string | null, query = '') => {
    const req = request(app.getHttpServer()).get(`/v1/reports/sales${query}`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const report = async (query = '', token = admin): Promise<SalesReport> => (await get(token, query).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'sales', ['Sales Burgers', 'Sales Wings']);
    b = await createTenant(prisma, 'elsewhere', ['Other Rice']);
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    burger = await addDish(a, 0, 'Burger', 1000);
    wings = await addDish(a, 1, 'Wings', 600);
    const rice = await addDish(b, 0, 'Rice', 5000);

    await sell('2026-07-15T10:00:00Z', [[burger, 2], [wings, 1]]); // today: £26, both brands
    await sell('2026-07-15T11:00:00Z', [[wings, 1]], { status: 'placed', locationId: south }); // today: £6
    await sell('2026-07-13T23:30:00Z', [[burger, 1]]); // 00:30 on the 14th in London: £10
    await sell('2026-07-08T23:00:00Z', [[burger, 1]]); // midnight on the 9th, the first moment of the 7 days: £10
    await sell('2026-07-15T12:00:00Z', [[burger, 9]], { status: 'cancelled' });
    await sell('2026-07-15T12:00:00Z', [[burger, 9]], { status: 'pending_payment' });
    // The week before runs from the 2nd to the 8th, up to 15:00 on the 8th.
    await sell('2026-07-08T13:59:00Z', [[wings, 2]]); // £12
    await sell('2026-07-08T15:00:00Z', [[wings, 5]]); // later that day: not compared yet
    await sell('2026-07-15T10:00:00Z', [[rice, 1]], { t: b });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('only admins, and only their own business (AC-07)', async () => {
    await get(null).expect(401);
    await get(kitchen).expect(403);
    await get(adminB, `?locationId=${a.location.id}`).expect(404);
    const other = await report('', adminB);
    expect(other.totals).toEqual({ orders: 1, salesPence: 5000, vatPence: 100, discountPence: 0, deliveryPence: 0 });
    expect(other.brands.map((x) => x.name)).toEqual(['Other Rice']);
  });

  it('counts paid orders on the kitchen’s own day, and compares with the same time a week earlier', async () => {
    const r = await report();
    expect([r.from, r.to]).toEqual(['2026-07-09', '2026-07-15']);
    expect(r.totals).toEqual({ orders: 4, salesPence: 5200, vatPence: 400, discountPence: 0, deliveryPence: 0 });
    expect(r.previous).toEqual({ orders: 1, salesPence: 1200, vatPence: 100, discountPence: 0, deliveryPence: 0 });
    expect(r.days.map((d) => [d.date.slice(8), d.orders, d.salesPence])).toEqual([
      ['09', 1, 1000],
      ['10', 0, 0],
      ['11', 0, 0],
      ['12', 0, 0],
      ['13', 0, 0],
      ['14', 1, 1000],
      ['15', 2, 3200],
    ]);
  });

  it('splits sales by brand, kitchen and dish, and every split adds up to the total', async () => {
    const r = await report();
    expect(r.brands.map((x) => [x.name, x.orders, x.salesPence])).toEqual([
      ['Sales Burgers', 3, 4000],
      ['Sales Wings', 2, 1200],
    ]);
    expect(r.locations.map((x) => [x.name, x.orders, x.salesPence])).toEqual([
      ['sales Kitchen', 3, 4600],
      ['South Kitchen', 1, 600],
    ]);
    expect(r.products.map((x) => [x.name, x.brandName, x.quantity, x.salesPence])).toEqual([
      ['Burger', 'Sales Burgers', 4, 4000],
      ['Wings', 'Sales Wings', 2, 1200],
    ]);
    for (const split of [r.days, r.brands, r.locations, r.products]) {
      expect(split.reduce((n, x) => n + x.salesPence, 0)).toBe(r.totals.salesPence);
    }
  });

  it('one kitchen, other periods, and a period without sales', async () => {
    expect((await report(`?locationId=${south}`)).totals).toEqual({ orders: 1, salesPence: 600, vatPence: 100, discountPence: 0, deliveryPence: 0 });
    const today = await report('?days=1');
    expect([today.from, today.days.length, today.totals.salesPence]).toEqual(['2026-07-15', 1, 3200]);
    expect(today.previous.salesPence).toBe(1200); // last Wednesday, up to the same time
    const weeks = await report('?days=28');
    expect([weeks.from, weeks.days.length, weeks.totals.orders]).toEqual(['2026-06-18', 28, 6]);
    const quiet = await report(`?days=1&locationId=${south}`);
    expect(quiet.previous).toEqual({ orders: 0, salesPence: 0, vatPence: 0, discountPence: 0, deliveryPence: 0 });
  });

  it('400 for a period or kitchen it doesn’t know', async () => {
    for (const query of ['?days=3', '?days=all', '?locationId=north', '?from=2026-01-01']) await get(admin, query).expect(400);
  });
});
