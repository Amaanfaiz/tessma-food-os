import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Row = { id: string };

describe('drivers (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let south: string; // a's second kitchen
  let ann: TestStaff;
  let annToken: string;
  let bob: string;
  let southDriver: string;
  let driverB: string;
  let admin: string;
  let kitchen: string;

  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const board = async (token: string) => (await call('get', '/v1/driver/orders', token).expect(200)).body.data;
  const ids = (list: Row[]) => list.map((o) => o.id);
  const act = (id: string, name: string, token: string | null, body?: object) => call('post', `/v1/driver/orders/${id}/${name}`, token, body);
  const staffStep = (id: string, name: string, body?: object) => call('post', `/v1/orders/${id}/${name}`, kitchen, body);
  const stored = (id: string) => prisma.order.findUniqueOrThrow({ where: { id } });
  const onKitchenScreen = async (id: string) =>
    (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, kitchen).expect(200)).body.data.orders.find((o: Row) => o.id === id);

  /** A cooked delivery, straight into the database: ordering and cooking have their own tests. */
  const cooked = async (over: object = {}, tenant = a) => {
    const at = new Date();
    const { id } = await prisma.order.create({
      data: {
        tenantId: tenant.tenant.id, locationId: tenant.location.id, status: 'ready', fulfilment: 'delivery',
        customerName: 'Test Customer', customerPhone: '07700 900123', collectionAt: at, deliverFrom: at, deliverUntil: at,
        deliveryLine1: '2 Example Road', deliveryLine2: 'Flat 3', deliveryCity: 'Testville', deliveryPostcode: 'WA14 1AB',
        deliveryFeePence: 199, deliveryVatRateBps: 2000, subtotalPence: 2000, vatPence: 366, totalPence: 2199,
        idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64),
        ...over,
      },
      select: { id: true },
    });
    await prisma.orderLine.create({
      data: {
        tenantId: tenant.tenant.id, orderId: id, productId: await product(tenant), brandId: tenant.brands[0].id, productName: 'Rice bowl',
        unitPricePence: 1000, quantity: 2, lineTotalPence: 2000, vatRateBps: 2000, modifiers: [{ name: 'Extra rice' }], prepStatus: 'ready',
      },
    });
    return id;
  };
  const products = new Map<string, string>();
  const product = async ({ tenant, brands }: Tenant) => {
    const known = products.get(tenant.id);
    if (known) return known;
    const [tenantId, brandId] = [tenant.id, brands[0].id];
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Bowls' } });
    const { id } = await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } });
    products.set(tenantId, id);
    return id;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'drive', ['Drive Rice']);
    b = await createTenant(prisma, 'driveother', ['Other Rice']);
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    const token = async (tenant: Tenant, role: 'admin' | 'kitchen' | 'driver', at?: string[]) => signIn(app, await createStaff(prisma, tenant.tenant.id, role, at));
    ann = await createStaff(prisma, a.tenant.id, 'driver', [a.location.id]);
    annToken = await signIn(app, ann);
    bob = await token(a, 'driver', [a.location.id]);
    southDriver = await token(a, 'driver', [south]);
    driverB = await token(b, 'driver');
    admin = await token(a, 'admin');
    kitchen = await token(a, 'kitchen', [a.location.id]);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('a driver is refused everywhere else: every staff route there is, also ones added later', async () => {
    type Layer = { route?: { path: string; methods: Record<string, boolean> } };
    const { stack } = (app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } }).router;
    const routes = stack
      .flatMap(({ route }) => (route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : []))
      .filter(({ path }) => path.startsWith('/v1/') && !path.startsWith('/v1/storefront/'));
    const allowed: string[] = [];
    let refused = 0;
    for (const { method, path } of routes) {
      const url = path.replace(/:\w+/g, randomUUID());
      if (path === '/v1/auth/sign-in' || path === '/v1/auth/sign-out') continue; // public; would end this session
      const { status } = await call(method as 'get', url, annToken);
      if (status === 403) refused += 1;
      else allowed.push(`${method} ${path}`);
    }
    expect(allowed.toSorted()).toEqual([
      'get /v1/auth/me',
      'get /v1/driver/orders',
      'post /v1/auth/change-password',
      'post /v1/driver/orders/:orderId/delivered',
      'post /v1/driver/orders/:orderId/messages',
      'post /v1/driver/orders/:orderId/return',
      'post /v1/driver/orders/:orderId/take',
      'post /v1/payments/stripe/events', // public: Stripe's signature decides, not a sign-in (stripe-payments.e2e-spec.ts)
    ]);
    expect(refused).toBeGreaterThan(40);
  });

  it('only drivers use the driver routes', async () => {
    const id = await cooked();
    for (const token of [admin, kitchen]) {
      await call('get', '/v1/driver/orders', token).expect(403);
      for (const name of ['take', 'delivered', 'return']) await act(id, name, token, { reason: 'other' }).expect(403);
    }
    await call('get', '/v1/driver/orders').expect(401);
    await act(id, 'take', null).expect(401);
  });

  it('shows cooked deliveries of their own kitchens, without who or where exactly', async () => {
    const id = await cooked();
    const cooking = await cooked({ status: 'preparing' });
    const collected = await cooked({
      fulfilment: 'collection', deliverFrom: null, deliverUntil: null, deliveryLine1: null, deliveryLine2: null, deliveryCity: null,
      deliveryPostcode: null, deliveryFeePence: 0, deliveryVatRateBps: null, totalPence: 2000,
    });
    const { waiting } = await board(annToken);
    expect(ids(waiting)).toContain(id);
    expect(ids(waiting)).not.toContain(cooking);
    expect(ids(waiting)).not.toContain(collected);
    expect(waiting.find((o: Row) => o.id === id)).toMatchObject({ area: 'WA14', itemCount: 2, locationName: a.location.name });
    expect(JSON.stringify(waiting)).not.toMatch(/Example Road|Flat 3|1AB|Test Customer|900123/);
    expect((await board(southDriver)).waiting).toEqual([]);
    expect((await board(driverB)).waiting).toEqual([]);
    for (const token of [southDriver, driverB]) {
      for (const name of ['take', 'delivered', 'return']) await act(id, name, token, { reason: 'other' }).expect(404);
    }
    await act(collected, 'take', annToken).expect(404);
    expect((await act(cooking, 'take', annToken).expect(409)).body.error.message).toBe('The order isn’t ready yet.');
  });

  it('taking it gives the address to that driver only, until it is delivered', async () => {
    const id = await cooked();
    const mine = (await act(id, 'take', annToken).expect(200)).body.data.mine.find((o: Row) => o.id === id);
    expect(mine).toMatchObject({
      customerName: 'Test Customer', customerPhone: '07700 900123',
      address: { line1: '2 Example Road', line2: 'Flat 3', city: 'Testville', postcode: 'WA14 1AB' },
      lines: [{ name: 'Rice bowl', options: ['Extra rice'], quantity: 2 }],
    });
    await act(id, 'take', annToken).expect(200); // a double tap
    expect((await act(id, 'take', bob).expect(409)).body.error.message).toBe('Another driver has this order.');
    expect((await act(id, 'delivered', bob).expect(409)).body.error.message).toBe('You don’t have this order any more.');
    await act(id, 'return', bob, { reason: 'other' }).expect(409);
    expect(JSON.stringify(await board(bob))).not.toContain(id);
    expect(await onKitchenScreen(id)).toMatchObject({ status: 'out_for_delivery', driverName: 'Test driver' });

    for (let i = 0; i < 2; i++) expect(ids((await act(id, 'delivered', annToken).expect(200)).body.data.mine)).not.toContain(id);
    expect(JSON.stringify(await board(annToken))).not.toContain(id);
    expect((await act(id, 'return', annToken, { reason: 'other' }).expect(409)).body.error.message).toBe('This order has been delivered.');
    const events = await prisma.orderStatusEvent.findMany({ where: { orderId: id }, orderBy: { id: 'asc' } });
    expect(events.map((e) => [e.toStatus, e.actorUserId])).toEqual([['out_for_delivery', ann.id], ['completed', ann.id]]);
    const audit = await prisma.auditEvent.findMany({ where: { entityId: id }, orderBy: { id: 'asc' } });
    expect(audit.map((e) => e.action)).toEqual(['order.out_for_delivery', 'order.completed']);
  });

  it('two drivers at the same moment: one gets it', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await cooked();
      const answers = await Promise.all([act(id, 'take', annToken), act(id, 'take', bob)]);
      expect(answers.map((r) => r.status).toSorted((x, y) => x - y)).toEqual([200, 409]);
      expect(await prisma.orderStatusEvent.count({ where: { orderId: id } })).toBe(1);
    }
  });

  it('couldn’t deliver: back to the kitchen with the reason, and anyone can take it again', async () => {
    const id = await cooked();
    await act(id, 'take', annToken).expect(200);
    await act(id, 'return', annToken, { reason: 'lazy' }).expect(400);
    await act(id, 'return', annToken).expect(400);
    for (let i = 0; i < 2; i++) await act(id, 'return', annToken, { reason: 'nobody_home' }).expect(200);
    expect(await prisma.orderStatusEvent.count({ where: { orderId: id } })).toBe(2);
    expect(await onKitchenScreen(id)).toMatchObject({ status: 'ready', driverName: null, deliveryProblem: 'nobody_home' });
    expect(ids((await board(annToken)).mine)).not.toContain(id);
    expect(await prisma.auditEvent.findFirst({ where: { entityId: id, action: 'order.brought_back' } })).toMatchObject({ changes: { reason: 'nobody_home' } });

    await act(id, 'take', bob).expect(200);
    expect(await onKitchenScreen(id)).toMatchObject({ driverName: 'Test driver', deliveryProblem: null });
    await act(id, 'return', bob, { reason: 'mistake' }).expect(200);
    expect(await onKitchenScreen(id)).toMatchObject({ status: 'ready', driverName: null, deliveryProblem: null });
  });

  it('works together with the kitchen’s own buttons', async () => {
    const id = await cooked();
    await staffStep(id, 'send-out').expect(200);
    expect((await act(id, 'take', annToken).expect(409)).body.error.message).toBe('The kitchen already sent this order out.');
    await staffStep(id, 'undo', { step: 'send_out' }).expect(200);
    await act(id, 'take', annToken).expect(200);
    await staffStep(id, 'send-out').expect(200); // already out: the driver keeps it
    expect((await stored(id)).driverId).toBe(ann.id);
    await staffStep(id, 'complete').expect(200); // the driver's phone died
    await act(id, 'delivered', annToken).expect(200);
    await staffStep(id, 'undo', { step: 'complete' }).expect(200);
    expect(ids((await board(annToken)).mine)).toContain(id);
    await staffStep(id, 'undo', { step: 'send_out' }).expect(200);
    expect(await stored(id)).toMatchObject({ status: 'ready', driverId: null });
    expect((await act(id, 'delivered', annToken).expect(409)).body.error.message).toBe('You don’t have this order any more.');
  });

  it('tells the driver when their order is cancelled, for an hour', async () => {
    const id = await cooked();
    await act(id, 'take', annToken).expect(200);
    await staffStep(id, 'cancel', { reason: 'customer_asked' }).expect(200);
    const after = await board(annToken);
    expect([ids(after.mine), ids(after.cancelled)]).toEqual([expect.not.arrayContaining([id]), [id]]);
    expect((await board(bob)).cancelled).toEqual([]);
    for (const [name, body] of [['delivered'], ['return', { reason: 'other' }], ['take']] as [string, object?][]) {
      expect((await act(id, name, annToken, body).expect(409)).body.error.message).toBe('This order was cancelled.');
    }
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(Date.now() + 61 * 60_000));
    expect((await board(annToken)).cancelled).toEqual([]);
  });

  it('a driver moved to another kitchen still finishes what they have', async () => {
    const carl = await createStaff(prisma, a.tenant.id, 'driver', [a.location.id]);
    const token = await signIn(app, carl);
    const id = await cooked();
    await act(id, 'take', token).expect(200);
    const waiting = await cooked();
    const body = { name: 'Carl Example', role: 'driver', isActive: true };
    await call('put', `/v1/staff/${carl.id}`, admin, { ...body, locationIds: [] }).expect(400); // a driver needs a kitchen
    await call('put', `/v1/staff/${carl.id}`, admin, { ...body, locationIds: [south] }).expect(200);
    const now = await board(token);
    expect([ids(now.mine), ids(now.waiting)]).toEqual([[id], []]);
    await act(waiting, 'take', token).expect(404);
    await act(id, 'delivered', token).expect(200);
  });

  it('the database refuses a driver on an order that is in the kitchen', async () => {
    const id = await cooked();
    await expect(prisma.order.update({ where: { id }, data: { driverId: ann.id } })).rejects.toThrow(/orders_driver_has_it/);
  });
});
