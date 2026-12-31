import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Tenant = Awaited<ReturnType<typeof createTenant>>;

/** A manager runs their own kitchens and sees nothing of the others (ADR 0043). */
describe('kitchen managers (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let north: string;
  let south: string;
  let boss: TestStaff;
  let admin: string;
  let manager: string; // of north
  let managerUser: TestStaff;
  let managerB: string; // of another business

  const call = (method: Method, token: string | null, path: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const person = (over: object = {}) => ({ name: 'Sam Example', email: `sam-${randomUUID().slice(0, 8)}@example.test`, role: 'kitchen', locationIds: [north], ...over });
  /** A paid, finished order at a kitchen, with a low rating. */
  const ratedOrder = async (locationId: string, totalPence: number) => {
    const { id } = await prisma.order.create({
      data: {
        tenantId: a.tenant.id, locationId, status: 'completed', idempotencyKey: randomUUID(), requestHash: 'x', customerName: 'Test Customer', customerPhone: '07700900123',
        collectionAt: new Date(), subtotalPence: totalPence, vatPence: 0, totalPence,
        payment: { create: { provider: 'test', status: 'succeeded', amountPence: totalPence } },
      },
    });
    const feedback = await prisma.orderFeedback.create({ data: { tenantId: a.tenant.id, orderId: id, rating: 1, comment: 'Cold', createdAt: new Date() } });
    return { id, feedbackId: feedback.id };
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'managed', ['Managed Burgers']);
    b = await createTenant(prisma, 'other', []);
    north = a.location.id;
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    boss = await createStaff(prisma, a.tenant.id, 'admin');
    admin = await signIn(app, boss);
    managerUser = await createStaff(prisma, a.tenant.id, 'manager', [north]);
    manager = await signIn(app, managerUser);
    managerB = await signIn(app, await createStaff(prisma, b.tenant.id, 'manager'));
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('is refused exactly what is for admins or drivers: every staff route there is, also ones added later', async () => {
    type Layer = { route?: { path: string; methods: Record<string, boolean> } };
    const { stack } = (app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } }).router;
    const routes = stack
      .flatMap(({ route }) => (route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : []))
      .filter(({ path }) => path.startsWith('/v1/') && !path.startsWith('/v1/storefront/') && !path.startsWith('/v1/auth/'));
    const refused: string[] = [];
    for (const { method, path } of routes) {
      const { status } = await call(method as Method, manager, path.slice(3).replace(/:\w+/g, randomUUID()));
      if (status === 403) refused.push(`${method} ${path.slice(3)}`);
    }
    expect(refused.toSorted()).toEqual(ADMIN_OR_DRIVER.toSorted());
  });

  it('changes their own kitchen, and gets "not found" for any other', async () => {
    const special = { hours: null };
    const day = new Date(Date.now() + 10 * 24 * 60 * 60_000).toISOString().slice(0, 10);
    const settings = (await call('get', manager, `/locations/${north}/collection-settings`).expect(200)).body.data;
    const table = { label: 'T1', seats: 4 };
    const changes: [Method, (id: string) => string, object, number][] = [
      ['put', (id) => `/locations/${id}/collection-settings`, settings, 200],
      ['put', (id) => `/locations/${id}/special-days/${day}`, special, 200],
      ['delete', (id) => `/locations/${id}/special-days/${day}`, {}, 200],
      ['put', (id) => `/locations/${id}/online-orders`, { on: false, minutes: 30 }, 200],
      ['put', (id) => `/locations/${id}/online-orders`, { on: true }, 200],
      ['put', (id) => `/locations/${id}/auto-accept`, { on: true }, 200],
      ['put', (id) => `/locations/${id}/delivery`, { paused: true }, 200],
      ['post', (id) => `/locations/${id}/stations`, { name: 'Grill' }, 201],
      ['put', (id) => `/locations/${id}/station-routes`, { routes: [] }, 200],
      ['post', (id) => `/locations/${id}/tables`, table, 201],
    ];
    for (const [method, path, body, status] of changes) {
      expect([path(':id'), (await call(method, manager, path(north), body)).status]).toEqual([path(':id'), status]);
      await call(method, manager, path(south), body).expect(404);
      await call(method, managerB, path(north), body).expect(404);
    }
    expect((await call('get', manager, '/locations').expect(200)).body.data.map((l: { id: string }) => l.id)).toEqual([north]);
  });

  it('a station is checked too, although its address has no kitchen in it', async () => {
    const mine = await prisma.station.create({ data: { tenantId: a.tenant.id, locationId: north, name: 'Fryer' } });
    const theirs = await prisma.station.create({ data: { tenantId: a.tenant.id, locationId: south, name: 'Fryer' } });
    await call('patch', manager, `/stations/${mine.id}`, { name: 'Fryers' }).expect(200);
    await call('patch', manager, `/stations/${theirs.id}`, { name: 'Mine now' }).expect(404);
    await call('patch', managerB, `/stations/${mine.id}`, { name: 'Mine now' }).expect(404);
    await call('patch', admin, `/stations/${theirs.id}`, { name: 'Fryers' }).expect(200);
  });

  it('delivery fees stay with the admin, because they are prices', async () => {
    const area = { name: 'Near', postcodes: ['TE1'], feePence: 0, minOrderPence: 0, minMinutes: 20, maxMinutes: 40 };
    await call('post', manager, `/locations/${north}/delivery-areas`, area).expect(403);
    const { areas } = (await call('post', admin, `/locations/${north}/delivery-areas`, area).expect(201)).body.data;
    await call('put', manager, `/delivery-areas/${areas[0].id}`, area).expect(403);
    await call('delete', manager, `/delivery-areas/${areas[0].id}`).expect(403);
    expect((await call('get', manager, `/locations/${north}/delivery`).expect(200)).body.data.areas).toHaveLength(1);
  });

  it('sales, ratings and what needs attention are only of their own kitchens', async () => {
    const mine = await ratedOrder(north, 1000);
    const theirs = await ratedOrder(south, 5000);
    const sales = async (token: string, query = '') => (await call('get', token, `/reports/sales?days=1${query}`).expect(200)).body.data;
    const seen = await sales(manager);
    expect([seen.totals.salesPence, seen.locations.map((l: { id: string }) => l.id)]).toEqual([1000, [north]]);
    expect((await sales(admin)).totals.salesPence).toBe(6000);
    expect((await sales(managerB)).totals.salesPence).toBe(0);
    await call('get', manager, `/reports/sales?locationId=${south}`).expect(404);
    await call('get', managerB, `/reports/sales?locationId=${north}`).expect(404);

    const list = async (token: string) => (await call('get', token, '/feedback?view=all').expect(200)).body.data;
    const own = await list(manager);
    expect([own.summary.count, own.summary.attention, own.feedback.map((f: { id: string }) => f.id)]).toEqual([1, 1, [mine.feedbackId]]);
    expect((await list(admin)).summary.count).toBe(2);
    const low = (await call('get', manager, '/attention').expect(200)).body.data.find((g: { kind: string }) => g.kind === 'low_rating');
    expect([low.count, low.items[0].id]).toEqual([1, mine.id]);

    await call('post', manager, `/feedback/${theirs.feedbackId}/handled`, { note: '' }).expect(404);
    await call('post', managerB, `/feedback/${mine.feedbackId}/handled`, { note: '' }).expect(404);
    await call('post', manager, `/feedback/${mine.feedbackId}/handled`, { note: 'Called' }).expect(200);
    await call('get', manager, `/orders/${mine.id}/messages`).expect(200);
    for (const [token, id] of [[manager, theirs.id], [managerB, mine.id]]) await call('get', token, `/orders/${id}/messages`).expect(404);
  });

  it('hires, changes and resets kitchen staff and drivers of their own kitchens', async () => {
    const { staff, temporaryPassword } = (await call('post', manager, '/staff', person({ role: 'driver' })).expect(201)).body.data;
    expect(staff).toMatchObject({ role: 'driver', locationIds: [north], canChange: true });
    await signIn(app, { id: staff.id, email: staff.email, password: temporaryPassword });
    await call('put', manager, `/staff/${staff.id}`, { name: 'Sam', role: 'kitchen', isActive: true, locationIds: [north] }).expect(200);
    await call('post', manager, `/staff/${staff.id}/reset-password`).expect(200);
    const event = await prisma.auditEvent.findFirst({ where: { tenantId: a.tenant.id, entityId: staff.id, action: 'staff.created' } });
    expect(event?.actorUserId).toBe(managerUser.id);
  });

  it('never makes a manager or an admin, nor gives a kitchen they don’t have', async () => {
    const { staff } = (await call('post', manager, '/staff', person()).expect(201)).body.data;
    const put = (over: object) => call('put', manager, `/staff/${staff.id}`, { name: 'Sam', role: 'kitchen', isActive: true, locationIds: [north], ...over });
    for (const role of ['manager', 'admin']) {
      await call('post', manager, '/staff', person({ role })).expect(403);
      await put({ role }).expect(403);
    }
    for (const locationIds of [[south], [north, south], [randomUUID()]]) {
      await call('post', manager, '/staff', person({ locationIds })).expect(404);
      await put({ locationIds }).expect(404);
    }
    expect(await prisma.staffUser.findFirst({ where: { id: staff.id }, select: { role: true, locations: { select: { locationId: true } } } })).toEqual({ role: 'kitchen', locations: [{ locationId: north }] });
  });

  it('sees nobody else’s staff, and can’t take over an account that also opens another kitchen', async () => {
    const southern = await createStaff(prisma, a.tenant.id, 'kitchen', [south]);
    const both = await createStaff(prisma, a.tenant.id, 'kitchen', [north, south]);
    const change = { name: 'X', role: 'kitchen', isActive: true, locationIds: [north] };
    const listed = (await call('get', manager, '/staff').expect(200)).body.data as { id: string; role: string; locationIds: string[]; canChange: boolean }[];
    const ids = listed.map((s) => s.id);
    for (const hidden of [southern.id, boss.id, managerUser.id]) {
      expect(ids).not.toContain(hidden);
      await call('get', manager, `/staff/${hidden}`).expect(404);
      await call('put', manager, `/staff/${hidden}`, change).expect(404);
    }
    for (const hidden of [southern.id, boss.id]) await call('post', manager, `/staff/${hidden}/reset-password`).expect(404);
    // Working in both: shown, without saying where else.
    expect(listed.find((s) => s.id === both.id)).toMatchObject({ locationIds: [north], canChange: false });
    await call('put', manager, `/staff/${both.id}`, change).expect(403);
    await call('post', manager, `/staff/${both.id}/reset-password`).expect(403);
    await signIn(app, both); // their password still works
    await call('get', managerB, `/staff/${both.id}`).expect(404);
    await call('post', managerB, `/staff/${both.id}/reset-password`).expect(404);
  });

  it('loses it all at once when an admin takes the kitchen or the role away', async () => {
    const user = await createStaff(prisma, a.tenant.id, 'manager', [north, south]);
    const token = await signIn(app, user);
    const set = (over: object) => call('put', admin, `/staff/${user.id}`, { name: 'M', role: 'manager', isActive: true, locationIds: [south], ...over }).expect(200);
    await call('get', token, `/reports/sales?locationId=${north}`).expect(200);
    await set({});
    await call('get', token, `/reports/sales?locationId=${north}`).expect(404);
    await call('post', token, '/staff', person()).expect(404); // north
    await set({ role: 'kitchen' });
    await call('get', token, '/reports/sales').expect(403);
    await call('post', token, '/staff', person({ locationIds: [south] })).expect(403);
    await call('post', admin, '/staff', person({ role: 'manager', locationIds: [] })).expect(400); // a manager of nothing
  });
});

/** Menus, prices, brands, customers, offers, catering, the activity log; and a driver's own page. */
const ADMIN_OR_DRIVER = [
  'delete /delivery-areas/:areaId',
  'get /audit-events',
  'get /catering-enquiries',
  'get /catering-enquiries/:enquiryId',
  'get /catering-menu',
  'get /customers/:customerId',
  'get /discounts',
  'get /discounts/:discountId',
  'get /driver/orders',
  'get /loyalty',
  'get /marketing',
  'get /marketing/campaigns',
  'get /marketing/campaigns/:campaignId',
  'get /marketing/messages',
  'get /price-requests',
  'patch /brands/:brandId',
  'patch /categories/:categoryId',
  'patch /locations/:locationId',
  'patch /modifier-groups/:groupId',
  'patch /modifiers/:modifierId',
  'patch /products/:productId',
  'post /brands',
  'post /brands/:brandId/categories',
  'post /brands/:brandId/modifier-groups',
  'post /brands/:brandId/products',
  'post /catering-enquiries/:enquiryId/quotes',
  'post /catering-enquiries/:enquiryId/quotes/preview',
  'post /catering-enquiries/:enquiryId/updates',
  'post /catering-menu/items',
  'post /customers/:customerId/stop-offers',
  'post /customers/search',
  'post /discounts',
  'post /driver/orders/:orderId/delivered',
  'post /driver/orders/:orderId/messages',
  'post /driver/orders/:orderId/return',
  'post /driver/orders/:orderId/take',
  'post /locations',
  'post /locations/:locationId/delivery-areas',
  'post /marketing/campaigns',
  'post /marketing/campaigns/:campaignId/release',
  'post /marketing/campaigns/:campaignId/stop',
  'post /marketing/run',
  'post /modifier-groups/:groupId/modifiers',
  'post /price-requests/:requestId/decision',
  'post /tax-rates',
  'put /catering-menu/items/:itemId',
  'put /catering-menu/settings',
  'put /delivery-areas/:areaId',
  'put /discounts/:discountId',
  'put /locations/:locationId/brands',
  'put /loyalty',
  'put /marketing/campaigns/:campaignId',
  'put /marketing/rules/:kind',
];
