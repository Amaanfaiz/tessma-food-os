import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Tenant = Awaited<ReturnType<typeof createTenant>>;

/** One brand in one kitchen: its sold-out dishes and its sales, and nothing else (ADR 0045). */
describe('brand managers (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant; // brands: Pair Burgers [0], Pair Wings [1], Pair Rice [2]; Rice only trades in the south
  let b: Tenant;
  let north: string;
  let south: string;
  let burgers: string;
  let wingsBrand: string;
  let riceBrand: string;
  let burger: string;
  let wings: string;
  let admin: string;
  let manager: string; // of north
  let user: TestStaff; // burgers in north
  let token: string;

  const call = (method: Method, who: string | null, path: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1${path}`);
    if (who) req.set('Authorization', `Bearer ${who}`);
    return body ? req.send(body) : req;
  };
  const person = (over: object = {}) => ({ name: 'Bo Example', email: `bo-${randomUUID().slice(0, 8)}@example.test`, role: 'brand_manager', locationIds: [north], brandId: burgers, ...over });
  const soldOut = (who: string, dish: string, at = north) => call('put', who, `/locations/${at}/dishes/${dish}/sold-out`, { soldOut: true });
  const sales = async (who: string, query = '') => (await call('get', who, `/reports/sales?days=1${query}`).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'pair', ['Pair Burgers', 'Pair Wings', 'Pair Rice']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    const tenantId = a.tenant.id;
    north = a.location.id;
    [burgers, wingsBrand, riceBrand] = a.brands.map((x) => x.id);
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    await prisma.brandLocation.deleteMany({ where: { tenantId, brandId: riceBrand } });
    await prisma.brandLocation.createMany({ data: [burgers, wingsBrand, riceBrand].map((brandId) => ({ tenantId, brandId, locationId: south })) });
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const dish = async (brandId: string, name: string, pricePence: number) => {
      const category = await prisma.category.create({ data: { tenantId, brandId, name: `${name} category` } });
      return (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] } })).id;
    };
    burger = await dish(burgers, 'Burger', 1200);
    wings = await dish(wingsBrand, 'Wings', 600);
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    manager = await signIn(app, await createStaff(prisma, tenantId, 'manager', [north]));
    user = await createStaff(prisma, tenantId, 'brand_manager', [north], burgers);
    token = await signIn(app, user);

    /** A paid order with a delivery fee of £3.00, and £1.20 off the burgers. */
    const order = async (locationId: string, brands: 'both' | 'wings', status: 'completed' | 'cancelled' = 'completed') => {
      const lines = [
        ...(brands === 'both' ? [{ tenantId, brandId: burgers, productId: burger, productName: 'Burger', unitPricePence: 1200, quantity: 2, vatRateBps: 2000, lineTotalPence: 2400, discountPence: 120 }] : []),
        { tenantId, brandId: wingsBrand, productId: wings, productName: 'Wings', unitPricePence: 600, quantity: 1, vatRateBps: 2000, lineTotalPence: 600, discountPence: 0 },
      ];
      const subtotalPence = lines.reduce((n, l) => n + l.lineTotalPence, 0);
      const offerPence = lines.reduce((n, l) => n + l.discountPence, 0);
      const totalPence = subtotalPence - offerPence + 300;
      const at = new Date();
      const { id } = await prisma.order.create({
        data: {
          tenantId, locationId, status, idempotencyKey: randomUUID(), requestHash: 'x', customerName: 'Test Customer', customerPhone: '07700900123',
          collectionAt: at, subtotalPence, offerPence, offerKind: offerPence ? 'birthday' : null, vatPence: 0, totalPence,
          fulfilment: 'delivery', deliverFrom: at, deliverUntil: at, deliveryLine1: '1 Test Street', deliveryCity: 'Testville', deliveryPostcode: 'M1 1AA', deliveryFeePence: 300, deliveryVatRateBps: 2000,
          payment: { create: { provider: 'test', status: 'succeeded', amountPence: totalPence } },
        },
      });
      await prisma.orderLine.createMany({ data: lines.map((l) => ({ ...l, orderId: id })) });
    };
    await order(north, 'both');
    await order(north, 'wings');
    await order(north, 'both', 'cancelled');
    await order(south, 'both');
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('gets exactly three routes, of every staff route there is, also ones added later', async () => {
    type Layer = { route?: { path: string; methods: Record<string, boolean> } };
    const { stack } = (app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } }).router;
    const routes = stack
      .flatMap(({ route }) => (route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : []))
      .filter(({ path }) => path.startsWith('/v1/') && !path.startsWith('/v1/storefront/') && !path.startsWith('/v1/auth/'))
      .filter(({ path }) => path !== '/v1/payments/stripe/events'); // for Stripe, which signs its calls; no staff session counts there
    expect(routes.length).toBeGreaterThan(80);
    const open: string[] = [];
    for (const { method, path } of routes) {
      const { status } = await call(method as Method, token, path.slice(3).replace(/:\w+/g, randomUUID()));
      if (status !== 403) open.push(`${method} ${path.slice(3)}`);
    }
    expect(open.toSorted()).toEqual(['get /locations/:locationId/dishes', 'get /reports/sales', 'put /locations/:locationId/dishes/:productId/sold-out']);
  });

  it('is told what they look after; nobody else is', async () => {
    const looksAfter = async (who: string) => (await call('get', who, '/auth/me').expect(200)).body.data.looksAfter;
    expect(await looksAfter(token)).toEqual({ kitchen: { id: north, name: a.location.name }, brand: { id: burgers, name: 'Pair Burgers' } });
    expect([await looksAfter(admin), await looksAfter(manager)]).toEqual([null, null]);
  });

  it('marks their own brand’s dishes sold out in their own kitchen, and finds no others', async () => {
    const { body } = await call('get', token, `/locations/${north}/dishes`).expect(200);
    expect([body.data.brands, body.data.brandId]).toEqual([[{ id: burgers, name: 'Pair Burgers' }], burgers]);
    expect(JSON.stringify(body)).not.toContain('Wings');
    await call('get', token, `/locations/${north}/dishes?brandId=${wingsBrand}`).expect(404);
    await call('get', token, `/locations/${south}/dishes`).expect(404);

    expect((await soldOut(token, burger).expect(200)).body.data.soldOut).toBe(true);
    await soldOut(token, wings).expect(404);
    await soldOut(token, burger, south).expect(404);
    const event = await prisma.auditEvent.findFirst({ where: { tenantId: a.tenant.id, action: 'product.sold_out_here' } });
    expect([event?.actorUserId, event?.entityId]).toEqual([user.id, burger]);
    expect(await prisma.kitchenSoldOut.findMany({ where: { tenantId: a.tenant.id }, select: { locationId: true, productId: true } })).toEqual([{ locationId: north, productId: burger }]);
  });

  it('never asks for, sets or approves a price', async () => {
    await call('put', token, `/locations/${north}/dishes/${burger}/price`, { pricePence: 1 }).expect(403);
    await call('delete', token, `/locations/${north}/dishes/${burger}/price`).expect(403);
    await call('get', token, '/price-requests').expect(403);
  });

  it('sees what their brand sold there: nothing of the other brands, the delivery or the other kitchens', async () => {
    const seen = await sales(token);
    // £24.00 of burgers with £1.20 off, of which a sixth is VAT.
    expect(seen.totals).toEqual({ orders: 1, salesPence: 2280, vatPence: 380, discountPence: 120, deliveryPence: 0 });
    expect(seen.days).toEqual([{ date: seen.to, orders: 1, salesPence: 2280 }]);
    expect(seen.brands).toEqual([{ id: burgers, name: 'Pair Burgers', orders: 1, salesPence: 2280 }]);
    expect(seen.locations).toEqual([{ id: north, name: a.location.name, orders: 1, salesPence: 2280 }]);
    expect(seen.products).toEqual([{ id: burger, name: 'Burger', brandName: 'Pair Burgers', quantity: 2, salesPence: 2280 }]);
    await call('get', token, `/reports/sales?locationId=${south}`).expect(404);
    // The same figure the kitchen's manager sees for that brand.
    const all = await sales(manager);
    expect(all.brands.find((x: { id: string }) => x.id === burgers).salesPence).toBe(2280);
    expect(all.totals.salesPence).toBe(4080); // with £6.00 of wings twice, and two delivery fees
  });

  it('is hired by an admin or by the manager of that kitchen', async () => {
    const { staff, temporaryPassword } = (await call('post', manager, '/staff', person()).expect(201)).body.data;
    expect(staff).toMatchObject({ role: 'brand_manager', locationIds: [north], brand: { id: burgers, name: 'Pair Burgers' }, canChange: true });
    await signIn(app, { id: staff.id, email: staff.email, password: temporaryPassword });
    const event = await prisma.auditEvent.findFirst({ where: { tenantId: a.tenant.id, entityId: staff.id, action: 'staff.created' } });
    expect(event?.changes).toEqual({ role: 'brand_manager', locationIds: [north], brand: 'Pair Burgers' });
    expect((await call('post', admin, '/staff', person({ locationIds: [south], brandId: riceBrand })).expect(201)).body.data.staff.brand.name).toBe('Pair Rice');
    await call('post', manager, '/staff', person({ locationIds: [south] })).expect(404);
    await call('post', token, '/staff', person()).expect(403);
  });

  it('needs one kitchen, and a brand that trades there', async () => {
    const paths = async (over: object) => (await call('post', admin, '/staff', person(over)).expect(400)).body.error.details.map((d: { path: string }) => d.path);
    expect(await paths({ brandId: null })).toEqual(['brandId']);
    expect(await paths({ locationIds: [] })).toEqual(['locationIds']);
    expect(await paths({ locationIds: [north, south] })).toEqual(['locationIds']);
    for (const brandId of [riceBrand, b.brands[0].id, randomUUID()]) await call('post', admin, '/staff', person({ brandId })).expect(404);
    await call('post', admin, '/staff', person({ locationIds: [b.location.id], brandId: b.brands[0].id })).expect(404);
  });

  it('moves at once: to another brand, another kitchen or another role', async () => {
    const mover = await createStaff(prisma, a.tenant.id, 'brand_manager', [north], burgers);
    const session = await signIn(app, mover);
    const set = async (over: object) => (await call('put', admin, `/staff/${mover.id}`, { name: 'M', role: 'brand_manager', isActive: true, locationIds: [north], brandId: burgers, ...over }).expect(200)).body.data;
    await soldOut(session, burger).expect(200);
    await set({ brandId: wingsBrand });
    await soldOut(session, burger).expect(404);
    await soldOut(session, wings).expect(200);
    await set({ locationIds: [south], brandId: wingsBrand });
    await soldOut(session, wings).expect(404);
    expect((await set({ role: 'kitchen' })).brand).toBeNull(); // sent along, but not kept
    await call('get', session, '/reports/sales').expect(403);
    await call('get', session, '/orders?view=open').expect(200);
  });

  it('has nothing left once the brand stops trading there', async () => {
    const link = { brandId_locationId: { brandId: burgers, locationId: north } };
    await prisma.brandLocation.update({ where: link, data: { isActive: false } });
    expect((await call('get', token, `/locations/${north}/dishes`).expect(200)).body.data).toMatchObject({ brands: [], brandId: null, categories: [] });
    await soldOut(token, burger).expect(404);
    await prisma.brandLocation.update({ where: link, data: { isActive: true } });
  });

  it('the database refuses the role without a brand, and a brand without the role', async () => {
    await expect(createStaff(prisma, a.tenant.id, 'brand_manager', [north])).rejects.toThrow(/staff_users_brand_fits_role/);
    await expect(createStaff(prisma, a.tenant.id, 'kitchen', [north], burgers)).rejects.toThrow(/staff_users_brand_fits_role/);
  });
});
