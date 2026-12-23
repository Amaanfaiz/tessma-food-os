import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const SLOT = '2026-12-15T13:00:00.000Z';
const ADDRESS = { line1: '2 Example Road', line2: 'Flat 3', city: 'Testville', postcode: 'wa141ab' };

describe('delivery orders (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  let productId: string;
  let areaId: string;
  let refund: MockInstance<PaymentProvider['refund']>;
  let now: MockInstance<Clock['now']>;

  const call = (method: 'get' | 'post' | 'put', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const shop = () => `/v1/storefront/${a.tenant.slug}`;
  const lines = (quantity: number) => [{ productId, optionIds: [], quantity }]; // £10.00 each, 20% VAT
  const price = async (postcode: string, quantity = 2) =>
    (await call('post', `${shop()}/locations/main/basket`, null, { lines: lines(quantity), delivery: { postcode } }).expect(200)).body.data;
  const body = (over: object = {}) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' },
    collectionAt: SLOT,
    lines: lines(2),
    delivery: ADDRESS,
    expectedTotalPence: 2199,
    paymentToken: 'test_approve',
    ...over,
  });
  const checkout = (order: object, token?: string) => call('post', `${shop()}/locations/main/orders`, token, order);
  const place = async (over: object = {}, token?: string) => (await checkout(body(over), token).expect(200)).body.data.id as string;
  const step = (id: string, name: string, data?: object, token: string | null = kitchen) => call('post', `/v1/orders/${id}/${name}`, token, data);
  const cook = async (id: string) => {
    await step(id, 'accept').expect(200);
    const { id: line } = await prisma.orderLine.findFirstOrThrow({ where: { orderId: id }, select: { id: true } });
    await step(id, 'prep', { lineIds: [line], to: 'ready' }).expect(200);
  };
  const stored = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { payment: true } });
  const customerPage = async (id: string) => (await call('get', `${shop()}/orders/${id}`).expect(200)).body.data;
  const board = async () => (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, kitchen).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    refund = vi.spyOn(app.get(PaymentProvider), 'refund');
    a = await createTenant(prisma, 'send', ['Send Rice']);
    b = await createTenant(prisma, 'sendother', []);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const tenantId = a.tenant.id;
    const brandId = a.brands[0].id;
    await prisma.openingHours.create({ data: { tenantId, locationId: a.location.id, weekday: 2, opensMinute: 660, closesMinute: 1320 } });
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Bowls' } });
    ({ id: productId } = await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } }));
    // 30 minutes from ordering, of which the kitchen needs 20.
    const area = { name: 'Near', postcodes: ['WA14'], feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 };
    const res = await call('post', `/v1/locations/${a.location.id}/delivery-areas`, admin, area).expect(201);
    areaId = res.body.data.areas[0].id;
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('prices the fee for a postcode, and says why it can’t be delivered', async () => {
    expect(await price('wa14 1ab')).toMatchObject({
      subtotalPence: 2000, totalPence: 2199, vatPence: 366, canCheckout: true, // 333 + 33
      delivery: { postcode: 'WA14 1AB', feePence: 199, travelMinutes: 10, windowMinutes: 15, problem: null },
    });
    expect(await price('WA14 1AB', 1)).toMatchObject({ canCheckout: false, delivery: { problem: 'Add £2.00 more for delivery. The minimum for WA14 1AB is £12.00.' } });
    expect(await price('M3 3AA')).toMatchObject({ totalPence: 2000, canCheckout: false, delivery: { feePence: 0, problem: expect.stringContaining('don’t deliver to M3 3AA') } });
  });

  it('stores the address, fee and times; the shareable order page has no address', async () => {
    const id = await place();
    expect(await stored(id)).toMatchObject({
      fulfilment: 'delivery', totalPence: 2199, vatPence: 366, deliveryFeePence: 199, deliveryVatRateBps: 2000,
      deliveryLine1: '2 Example Road', deliveryLine2: 'Flat 3', deliveryCity: 'Testville', deliveryPostcode: 'WA14 1AB',
      collectionAt: new Date(SLOT), deliverFrom: new Date('2026-12-15T13:10:00Z'), deliverUntil: new Date('2026-12-15T13:25:00Z'),
      payment: { amountPence: 2199 },
    });
    const times = { from: '2026-12-15T13:10:00.000Z', until: '2026-12-15T13:25:00.000Z' };
    const page = await customerPage(id);
    expect(page.delivery).toEqual({ postcode: 'WA14 1AB', ...times, feePence: 199 });
    expect(JSON.stringify(page)).not.toMatch(/Example Road|Flat 3|Test Customer|900123/);

    const detail = (await call('get', `/v1/orders/${id}`, kitchen).expect(200)).body.data;
    expect(detail.delivery).toEqual({ ...times, line1: '2 Example Road', line2: 'Flat 3', city: 'Testville', postcode: 'WA14 1AB', note: null, feePence: 199 });
    const onBoard = (await board()).orders.find((o: { id: string }) => o.id === id);
    expect(onBoard).toMatchObject({ isDelivery: true, collectionAt: SLOT });
    expect(JSON.stringify(onBoard)).not.toMatch(/Example Road|WA14/);
    await call('get', `/v1/orders/${id}`, adminB).expect(404);
  });

  it('keeps the fee of the moment when the area changes later', async () => {
    const id = await place();
    const area = { name: 'Near', postcodes: ['WA14'], feePence: 299, minOrderPence: 1200, minMinutes: 60, maxMinutes: 90 };
    await call('put', `/v1/delivery-areas/${areaId}`, admin, area).expect(200);
    expect((await checkout(body()).expect(409)).body.error.code).toBe('basket_changed'); // they saw the old fee
    expect(await customerPage(id)).toMatchObject({ totalPence: 2199, delivery: { feePence: 199, from: '2026-12-15T13:10:00.000Z' } });
    await call('put', `/v1/delivery-areas/${areaId}`, admin, { ...area, feePence: 199, minMinutes: 30, maxMinutes: 45 }).expect(200);
  });

  it('refuses what can’t be delivered, and nothing is stored or charged', async () => {
    const before = await prisma.order.count({ where: { tenantId: a.tenant.id } });
    const refused = async (over: object) => (await checkout(body(over)).expect(409)).body.error;
    expect(await refused({ delivery: { ...ADDRESS, postcode: 'M3 3AA' }, expectedTotalPence: 2000 })).toMatchObject({ code: 'delivery_unavailable' });
    expect(await refused({ lines: lines(1), expectedTotalPence: 1199 })).toMatchObject({ code: 'delivery_unavailable', message: expect.stringContaining('Add £2.00 more') });
    expect(await refused({ expectedTotalPence: 2000 })).toMatchObject({ code: 'basket_changed' }); // without the fee
    await call('put', `/v1/locations/${a.location.id}/delivery`, admin, { paused: true }).expect(200);
    expect(await refused({})).toMatchObject({ code: 'delivery_unavailable', message: expect.stringContaining('paused') });
    await place({ delivery: undefined, expectedTotalPence: 2000 }); // collecting still works
    await call('put', `/v1/locations/${a.location.id}/delivery`, admin, { paused: false }).expect(200);
    const missing = await checkout(body({ delivery: { ...ADDRESS, line1: ' ', city: '', postcode: 'WA14' } })).expect(400);
    expect(missing.body.error.details.map((d: { path: string }) => d.path).toSorted()).toEqual(['delivery.city', 'delivery.line1', 'delivery.postcode']);
    expect(await prisma.order.count({ where: { tenantId: a.tenant.id } })).toBe(before + 1);
  });

  it('the same checkout sent again is one order; with another address it isn’t the same', async () => {
    const order = body();
    const first = await checkout(order).expect(200);
    expect((await checkout(order).expect(200)).body.data.id).toBe(first.body.data.id);
    expect((await checkout({ ...order, delivery: { ...ADDRESS, line1: '9 Example Road' } }).expect(409)).body.error.code).toBe('already_ordered');
  });

  it('goes out before it is delivered; every tap can be repeated and taken back', async () => {
    const id = await place();
    expect((await step(id, 'send-out').expect(409)).body.error.message).toBe('The order isn’t ready yet.');
    await cook(id);
    expect((await step(id, 'complete').expect(409)).body.error.message).toBe('Send the order out first.');
    for (let i = 0; i < 2; i++) expect((await step(id, 'send-out').expect(200)).body.data.status).toBe('out_for_delivery');
    expect((await board()).orders.map((o: { id: string }) => o.id)).toContain(id);
    expect((await call('get', '/v1/orders?view=open', kitchen).expect(200)).body.data.orders.map((o: { id: string }) => o.id)).toContain(id);

    expect((await step(id, 'undo', { step: 'send_out' }).expect(200)).body.data.status).toBe('ready');
    await step(id, 'send-out').expect(200);
    expect((await step(id, 'complete').expect(200)).body.data.status).toBe('completed');
    await step(id, 'undo', { step: 'send_out' }).expect(409); // it has moved on
    expect((await step(id, 'undo', { step: 'complete' }).expect(200)).body.data.status).toBe('out_for_delivery');
    await step(id, 'complete').expect(200);
    const actions = (await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: id }, orderBy: { id: 'asc' } })).map((e) => e.action);
    expect(actions.filter((x) => x === 'order.out_for_delivery')).toHaveLength(2);
    expect(actions).toEqual(expect.arrayContaining(['order.undo_send_out', 'order.undo_complete']));
  });

  it('an order to collect can’t be sent out; another tenant and signed-out callers can’t either', async () => {
    const collected = await place({ delivery: undefined, expectedTotalPence: 2000 });
    await cook(collected);
    expect((await step(collected, 'send-out').expect(409)).body.error.message).toContain('will be collected');
    const id = await place();
    await cook(id);
    await step(id, 'send-out', undefined, adminB).expect(404);
    await step(id, 'send-out', undefined, null).expect(401);
    expect((await stored(id)).status).toBe('ready');
  });

  it('cancelling on the way refunds the fee too; once delivered it is too late', async () => {
    const id = await place();
    await cook(id);
    await step(id, 'send-out').expect(200);
    await step(id, 'cancel', { reason: 'other' }).expect(200);
    expect(refund).toHaveBeenLastCalledWith(expect.objectContaining({ idempotencyKey: id, amountPence: 2199 }));
    const done = await place();
    await cook(done);
    await step(done, 'send-out').expect(200);
    await step(done, 'complete').expect(200);
    expect((await step(done, 'cancel', { reason: 'other' }).expect(409)).body.error.message).toContain('delivered');
  });

  it('counts for the kitchen’s limit per time, together with collections', async () => {
    const collectionAt = '2026-12-15T15:00:00.000Z';
    await prisma.location.update({ where: { id: a.location.id }, data: { collectionMaxOrders: 1 } });
    await place({ collectionAt });
    expect((await checkout(body({ collectionAt, delivery: undefined, expectedTotalPence: 2000 })).expect(409)).body.error.code).toBe('slot_unavailable');
    await prisma.location.update({ where: { id: a.location.id }, data: { collectionMaxOrders: null } });
  });

  it('shows in the customer’s account and as fees in the sales figures', async () => {
    const password = randomBytes(12).toString('base64url');
    const who = { name: 'Sam Example', email: `sam-${randomUUID().slice(0, 8)}@example.test`, password };
    const token = (await call('post', `${shop()}/account/sign-up`, null, who).expect(201)).body.data.token as string;
    const id = await place({}, token);
    const { orders } = (await call('get', `${shop()}/account/orders`, token).expect(200)).body.data;
    expect(orders).toMatchObject([{ id, delivery: { from: '2026-12-15T13:10:00.000Z', until: '2026-12-15T13:25:00.000Z' } }]);

    const paid = await prisma.order.aggregate({
      where: { tenantId: a.tenant.id, status: { notIn: ['pending_payment', 'cancelled'] } },
      _sum: { deliveryFeePence: true, totalPence: true },
    });
    now.mockReturnValue(new Date());
    const report = (await call('get', '/v1/reports/sales?days=7', admin).expect(200)).body.data;
    now.mockReturnValue(NOW);
    expect(report.totals).toMatchObject({ salesPence: paid._sum.totalPence, deliveryPence: paid._sum.deliveryFeePence });
    expect(report.brands[0].salesPence).toBe(report.totals.salesPence - report.totals.deliveryPence);
  });

  it('the database refuses half an address, and a fee on an order to collect', async () => {
    const id = await place();
    await expect(prisma.order.update({ where: { id }, data: { deliveryLine1: null } })).rejects.toThrow();
    const collected = await place({ delivery: undefined, expectedTotalPence: 2000 });
    await expect(prisma.order.update({ where: { id: collected }, data: { deliveryFeePence: 100, totalPence: 2100 } })).rejects.toThrow();
    await expect(prisma.order.update({ where: { id: collected }, data: { status: 'out_for_delivery' } })).rejects.toThrow();
  });
});
