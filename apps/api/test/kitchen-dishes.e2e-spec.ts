import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Method = 'get' | 'post' | 'put' | 'delete';

// Tuesday 14 July 2026. London is an hour ahead of UTC, so its days start at 23:00 UTC.
const TUESDAY = new Date('2026-07-14T11:00:00Z');
const LATE_TUESDAY = new Date('2026-07-14T22:59:00Z'); // 23:59 in the kitchen
const WEDNESDAY = new Date('2026-07-14T23:00:00Z'); // midnight in the kitchen
const NOON_WEDNESDAY = new Date('2026-07-15T11:00:00Z');
const NOON_THURSDAY = new Date('2026-07-16T11:00:00Z');

/** Sold out and prices per kitchen; an admin approves the prices (ADR 0044). */
describe('dishes of one kitchen (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let now: MockInstance<Clock['now']>;
  let a: Tenant;
  let b: Tenant;
  let north: string;
  let south: string;
  let admin: string;
  let manager: string; // of north
  let kitchen: string;
  let driver: string;
  let adminB: string;
  let managerB: string;
  let burger: string;
  let fries: string;
  let wings: string; // its brand trades nowhere
  let rice: string; // of another business

  const call = (method: Method, token: string | null, path: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const dishPath = (what: string, id = burger, at = north) => `/locations/${at}/dishes/${id}/${what}`;
  const ask = (token: string, pricePence: number | null, id = burger, at = north) => call('put', token, dishPath('price', id, at), { pricePence });
  const list = async () => (await call('get', admin, '/price-requests').expect(200)).body.data;
  const decide = (token: string, id: string, approve: boolean) => call('post', token, `/price-requests/${id}/decision`, { approve });
  /** The menu customers see. */
  const menu = async (slug: 'main' | 'south', id = burger) => {
    const { body } = await call('get', null, `/storefront/${a.tenant.slug}/locations/${slug}/brands/cafe-burgers/menu`).expect(200);
    const { pricePence, isAvailable } = body.data.categories.flatMap((c: { products: { id: string }[] }) => c.products).find((p: { id: string }) => p.id === id);
    return { pricePence, isAvailable };
  };
  const basket = async (slug: 'main' | 'south', id = burger) =>
    (await call('post', null, `/storefront/${a.tenant.slug}/locations/${slug}/basket`, { lines: [{ productId: id, optionIds: [], quantity: 2 }] }).expect(200)).body.data;
  const takeOrder = (expectedTotalPence: number, at = north) =>
    call('post', kitchen, `/locations/${at}/till/orders`, {
      idempotencyKey: randomUUID(), kind: 'takeaway', payment: 'cash', lines: [{ productId: burger, optionIds: [], quantity: 1 }], expectedTotalPence,
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(TUESDAY);
    a = await createTenant(prisma, 'dishes', ['Cafe Burgers', 'Cafe Wings']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    north = a.location.id;
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    await prisma.brandLocation.create({ data: { tenantId: a.tenant.id, brandId: a.brands[0].id, locationId: south } });
    await prisma.brandLocation.updateMany({ where: { tenantId: a.tenant.id, brandId: a.brands[1].id }, data: { isActive: false } });
    const dish = async (t: Tenant, brand: number, name: string, pricePence: number) => {
      const key = { tenantId: t.tenant.id, brandId: t.brands[brand].id };
      const rate = await prisma.taxRate.upsert({
        where: { tenantId_name: { tenantId: t.tenant.id, name: 'Standard' } }, update: {}, create: { tenantId: t.tenant.id, name: 'Standard', rateBps: 2000 },
      });
      const category = await prisma.category.create({ data: { ...key, name: `${name} category` } });
      return (await prisma.product.create({ data: { ...key, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] } })).id;
    };
    burger = await dish(a, 0, 'Burger', 900);
    fries = await dish(a, 0, 'Fries', 300);
    wings = await dish(a, 1, 'Wings', 650);
    rice = await dish(b, 0, 'Rice', 500);
    const staff = async (t: Tenant, role: 'admin' | 'manager' | 'kitchen' | 'driver', at?: string[]) => signIn(app, await createStaff(prisma, t.tenant.id, role, at));
    [admin, manager, kitchen, driver, adminB, managerB] = [
      await staff(a, 'admin'), await staff(a, 'manager', [north]), await staff(a, 'kitchen'), await staff(a, 'driver'), await staff(b, 'admin'), await staff(b, 'manager'),
    ];
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });
  beforeEach(async () => {
    now.mockReturnValue(TUESDAY);
    await prisma.kitchenPrice.deleteMany({ where: { tenantId: a.tenant.id } });
    await prisma.kitchenSoldOut.deleteMany({ where: { tenantId: a.tenant.id } });
  });

  it('sold out in one kitchen: at once, on the menu, in the basket and on the till, and only there', async () => {
    const { body } = await call('put', manager, dishPath('sold-out'), { soldOut: true }).expect(200);
    expect(body.data).toMatchObject({ soldOut: true, soldOutEverywhere: false, pricePence: 900 });
    expect(await menu('main')).toEqual({ pricePence: 900, isAvailable: false });
    expect(await menu('main', fries)).toEqual({ pricePence: 300, isAvailable: true });
    expect(await menu('south')).toEqual({ pricePence: 900, isAvailable: true });
    expect((await basket('main')).canCheckout).toBe(false);
    expect((await basket('south')).canCheckout).toBe(true);
    await takeOrder(900).expect(409);
    await takeOrder(900, south).expect(200);

    await call('put', manager, dishPath('sold-out'), { soldOut: true }).expect(200); // again changes nothing
    await call('put', manager, dishPath('sold-out'), { soldOut: false }).expect(200);
    expect(await menu('main')).toEqual({ pricePence: 900, isAvailable: true });
    const events = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: burger, action: { in: ['product.sold_out_here', 'product.back_here'] } }, orderBy: { id: 'asc' } });
    expect(events.map((e) => [e.action, e.changes])).toEqual([
      ['product.sold_out_here', { kitchen: a.location.name }],
      ['product.back_here', { kitchen: a.location.name }],
    ]);
  });

  it('a dish sold out here is left out of what is popular here', async () => {
    await takeOrder(900).expect(200);
    const popular = async () => (await call('get', null, `/storefront/${a.tenant.slug}/locations/main/popular`).expect(200)).body.data;
    expect(await popular()).toContain(burger);
    await call('put', manager, dishPath('sold-out'), { soldOut: true }).expect(200);
    expect(await popular()).not.toContain(burger);
  });

  it('sold out for the whole brand stays sold out, whatever a kitchen says', async () => {
    await call('put', manager, dishPath('sold-out'), { soldOut: true }).expect(200);
    await prisma.product.update({ where: { id: burger }, data: { isAvailable: false } });
    const { body } = await call('put', manager, dishPath('sold-out'), { soldOut: false }).expect(200);
    expect(body.data).toMatchObject({ soldOut: false, soldOutEverywhere: true });
    expect((await menu('main')).isAvailable).toBe(false);
    await prisma.product.update({ where: { id: burger }, data: { isAvailable: true } });
  });

  it('a new price: asked, approved, and paid from the next morning, only here', async () => {
    const asked = (await ask(manager, 1050).expect(200)).body.data;
    expect(asked).toMatchObject({ pricePence: 900, brandPricePence: 900, next: null, asked: { pricePence: 1050, by: 'Test manager' }, declined: null });
    expect((await menu('main')).pricePence).toBe(900);

    const [waiting, ...others] = await list();
    expect(others).toEqual([]);
    expect(waiting).toEqual({
      id: expect.any(String), dish: 'Burger', brand: 'Cafe Burgers', kitchen: { id: north, name: a.location.name }, nowPence: 900, brandPricePence: 900, pricePence: 1050,
      by: 'Test manager', at: TUESDAY.toISOString(), startsOn: '2026-07-15',
    });
    const attention = (await call('get', admin, '/attention').expect(200)).body.data;
    expect(attention.find((g: { kind: string }) => g.kind === 'price_request')).toMatchObject({ count: 1, items: [{ dish: 'Burger', nowPence: 900, pricePence: 1050 }] });
    expect(JSON.stringify((await call('get', manager, '/attention').expect(200)).body)).not.toContain('price_request');

    expect((await decide(admin, waiting.id, true).expect(200)).body.data).toEqual({ startsOn: '2026-07-15' });
    await decide(admin, waiting.id, false).expect(409); // once
    expect(await list()).toEqual([]);

    // The old price until the day is over; the order keeps what was paid.
    now.mockReturnValue(LATE_TUESDAY);
    expect((await menu('main')).pricePence).toBe(900);
    const dishes = (await call('get', manager, `/locations/${north}/dishes`).expect(200)).body.data;
    expect(dishes.categories[0].dishes[0]).toMatchObject({ pricePence: 900, next: { pricePence: 1050, startsOn: '2026-07-15' }, asked: null });
    await takeOrder(1050).expect(409);
    const before = (await takeOrder(900).expect(200)).body.data.id;

    now.mockReturnValue(WEDNESDAY);
    expect((await menu('main')).pricePence).toBe(1050);
    expect((await menu('south')).pricePence).toBe(900);
    expect((await basket('main')).totalPence).toBe(2100);
    expect((await basket('south')).totalPence).toBe(1800);
    await takeOrder(900).expect(409); // an old screen can't take the old price
    const after = (await takeOrder(1050).expect(200)).body.data.id;
    const lines = await prisma.orderLine.findMany({ where: { orderId: { in: [before, after] } }, orderBy: { unitPricePence: 'asc' }, select: { orderId: true, unitPricePence: true } });
    expect(lines).toEqual([{ orderId: before, unitPricePence: 900 }, { orderId: after, unitPricePence: 1050 }]);
  });

  it('back to the brand’s price, and then it follows the brand', async () => {
    await ask(admin, 1050).expect(200);
    now.mockReturnValue(NOON_WEDNESDAY);
    await prisma.product.update({ where: { id: burger }, data: { pricePence: 950 } });
    expect((await menu('main')).pricePence).toBe(1050); // its own price stays
    await ask(manager, null).expect(200);
    await decide(admin, (await list())[0].id, true).expect(200);
    now.mockReturnValue(NOON_THURSDAY);
    expect((await menu('main')).pricePence).toBe(950);
    await prisma.product.update({ where: { id: burger }, data: { pricePence: 900 } });
    expect((await menu('main')).pricePence).toBe(900);
  });

  it('no: the price stays, and the manager sees the answer until they ask again', async () => {
    await ask(manager, 2000).expect(200);
    await decide(admin, (await list())[0].id, false).expect(200);
    const seen = (await call('get', manager, `/locations/${north}/dishes`).expect(200)).body.data.categories[0].dishes[0];
    expect(seen).toMatchObject({ pricePence: 900, next: null, asked: null, declined: { pricePence: 2000 } });
    now.mockReturnValue(NOON_WEDNESDAY);
    expect((await menu('main')).pricePence).toBe(900);
    expect((await ask(manager, 1000).expect(200)).body.data).toMatchObject({ asked: { pricePence: 1000 }, declined: null });
  });

  it('asking again replaces the question; taking it back closes it', async () => {
    await ask(manager, 1000).expect(200);
    const [{ id: first }] = await list();
    await ask(manager, 1100).expect(200);
    expect((await list()).map((r: { pricePence: number }) => r.pricePence)).toEqual([1100]);
    await decide(admin, first, true).expect(409);
    const taken = (await call('delete', manager, dishPath('price')).expect(200)).body.data;
    expect(taken).toMatchObject({ asked: null, next: null, pricePence: 900 });
    await call('delete', manager, dishPath('price')).expect(409);
    expect(await list()).toEqual([]);
  });

  it('two people asking at the same moment leave one open question', async () => {
    const answers = await Promise.all([1000, 1100, 1200].map((p) => ask(manager, p)));
    expect(answers.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    expect(await list()).toHaveLength(1);
  });

  it('an admin’s own price needs nobody, and starts the next morning too', async () => {
    await ask(manager, 1000).expect(200);
    expect((await ask(admin, 1200).expect(200)).body.data).toMatchObject({ pricePence: 900, next: { pricePence: 1200, startsOn: '2026-07-15' }, asked: null });
    // Changed their mind the same day: the last one counts.
    now.mockReturnValue(LATE_TUESDAY);
    await ask(admin, 1150).expect(200);
    now.mockReturnValue(WEDNESDAY);
    expect((await menu('main')).pricePence).toBe(1150);
  });

  it('refuses amounts that can’t be a price, and the price it already has', async () => {
    for (const pricePence of [-1, 9.5, 100_001, '900']) await call('put', manager, dishPath('price'), { pricePence }).expect(400);
    await call('put', manager, dishPath('price'), {}).expect(400);
    await ask(manager, 900).expect(400);
    await ask(manager, null).expect(400);
  });

  it('a manager only in their own kitchen; kitchen staff and drivers not at all; other businesses find nothing', async () => {
    await ask(manager, 1000).expect(200);
    const [{ id }] = await list();
    const routes: [Method, (at: string, dish: string) => string, object?][] = [
      ['get', (at) => `/locations/${at}/dishes`],
      ['put', (at, dish) => dishPath('sold-out', dish, at), { soldOut: true }],
      ['put', (at, dish) => dishPath('price', dish, at), { pricePence: 1 }],
      ['delete', (at, dish) => dishPath('price', dish, at)],
    ];
    for (const [method, path, body] of routes) {
      await call(method, manager, path(south, burger), body).expect(404);
      await call(method, adminB, path(north, burger), body).expect(404);
      await call(method, managerB, path(north, burger), body).expect(404);
      await call(method, kitchen, path(north, burger), body).expect(403);
      await call(method, driver, path(north, burger), body).expect(403);
      await call(method, null, path(north, burger), body).expect(401);
      if (method === 'get') continue;
      await call(method, manager, path(north, wings), body).expect(404); // not sold here
      await call(method, manager, path(north, rice), body).expect(404);
    }
    await call('get', manager, `/locations/${north}/dishes?brandId=${a.brands[1].id}`).expect(404);
    for (const token of [manager, kitchen, driver]) {
      await call('get', token, '/price-requests').expect(403);
      await decide(token, id, true).expect(403);
    }
    expect((await call('get', adminB, '/price-requests').expect(200)).body.data).toEqual([]);
    await decide(adminB, id, true).expect(404);
    expect(await list()).toHaveLength(1);
  });
});
