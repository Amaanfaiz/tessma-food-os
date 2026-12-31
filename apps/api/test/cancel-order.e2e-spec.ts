import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { beforeEach, vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const SLOT = '2026-12-15T13:00:00.000Z';
const SOLD_OUT = { reason: 'sold_out' };

describe('cancelling an order (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  let productId: string;
  let refund: MockInstance<PaymentProvider['refund']>;
  let now: MockInstance<Clock['now']>;

  const call = (method: 'get' | 'post' | 'put', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const shop = () => `/v1/storefront/${a.tenant.slug}`;
  const body = (over: object = {}) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' },
    collectionAt: SLOT,
    lines: [{ productId, optionIds: [], quantity: 1 }],
    expectedTotalPence: 1000,
    paymentToken: 'test_approve',
    ...over,
  });
  const checkout = (order: object, token?: string) => call('post', `${shop()}/locations/main/orders`, token, order);
  const place = async (over: object = {}, token?: string) => (await checkout(body(over), token).expect(200)).body.data.id as string;
  const cancel = (id: string, token: string | null = kitchen, reason: object = SOLD_OUT) => call('post', `/v1/orders/${id}/cancel`, token, reason);
  const step = (id: string, name: string, data?: object) => call('post', `/v1/orders/${id}/${name}`, kitchen, data).expect(200);
  const cook = async (id: string) => {
    await step(id, 'accept');
    const { id: line } = await prisma.orderLine.findFirstOrThrow({ where: { orderId: id }, select: { id: true } });
    await step(id, 'prep', { lineIds: [line], to: 'ready' });
  };
  const stored = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { payment: true } });
  const customerPage = async (id: string) => (await call('get', `${shop()}/orders/${id}`).expect(200)).body.data;
  const board = async () => (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, kitchen).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    refund = vi.spyOn(app.get(PaymentProvider), 'refund');
    a = await createTenant(prisma, 'cancel', ['Cancel Rice']);
    b = await createTenant(prisma, 'cancelother', []);
    const tenantId = a.tenant.id;
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    await prisma.openingHours.create({ data: { tenantId, locationId: a.location.id, weekday: 2, opensMinute: 660, closesMinute: 1320 } });
    const brandId = a.brands[0].id;
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Rice' } });
    productId = (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } })).id;
  });
  beforeEach(() => void refund.mockClear());
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('kitchen staff cancel a paid order: all the money goes back, and everyone can see it', async () => {
    const id = await place();
    const { data } = (await cancel(id).expect(200)).body;
    expect(data).toMatchObject({ status: 'cancelled', cancellation: { reason: 'sold_out', refunded: true } });
    expect(data.history.at(-1)).toMatchObject({ status: 'cancelled', undone: false, by: expect.any(String) });
    expect(refund).toHaveBeenCalledExactlyOnceWith({ idempotencyKey: id, chargeReference: `simulated_${id}`, amountPence: 1000 });
    expect((await stored(id)).payment).toMatchObject({ status: 'succeeded', refundedAt: NOW, refundReference: `simulated_refund_${id}` });

    const page = await customerPage(id);
    expect(page).toMatchObject({ status: 'cancelled', cancellation: { reason: 'sold_out', refunded: true } });
    expect(JSON.stringify(page)).not.toContain('Test Customer');
    const { events } = (await call('get', '/v1/audit-events?area=orders', admin).expect(200)).body.data;
    expect(events.slice(0, 2)).toMatchObject([
      { action: 'order.refunded', changes: { amountPence: 1000 } },
      { action: 'order.cancelled', changes: { reason: 'sold_out' } },
    ]);
  });

  it('works at every step until it is collected', async () => {
    const accepted = await place();
    await step(accepted, 'accept');
    await cancel(accepted).expect(200);
    const ready = await place();
    await cook(ready);
    await cancel(ready, admin, { reason: 'customer_asked' }).expect(200);

    const collected = await place();
    await cook(collected);
    await step(collected, 'complete');
    refund.mockClear();
    expect((await cancel(collected).expect(409)).body.error.message).toContain('collected');
    expect(refund).not.toHaveBeenCalled();
    expect((await stored(collected)).status).toBe('completed');
  });

  it('a cancelled order can’t be cooked, handed over or brought back', async () => {
    const id = await place();
    await step(id, 'accept');
    await cancel(id).expect(200);
    const { id: line } = await prisma.orderLine.findFirstOrThrow({ where: { orderId: id }, select: { id: true } });
    for (const [name, data] of [['accept'], ['complete'], ['prep', { lineIds: [line], to: 'ready' }], ['undo', { step: 'accept' }], ['undo', { step: 'complete' }]] as const) {
      await call('post', `/v1/orders/${id}/${name}`, kitchen, data).expect(409);
    }
    expect((await stored(id)).status).toBe('cancelled');
  });

  it('pressed twice, or by two people at once: one refund is recorded and the first reason stays', async () => {
    const id = await place();
    const answers = await Promise.all([cancel(id), cancel(id, admin), cancel(id)]);
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    await cancel(id, admin, { reason: 'other' }).expect(200);
    expect((await stored(id)).cancelReason).toBe('sold_out');
    const count = (action: string) => prisma.auditEvent.count({ where: { tenantId: a.tenant.id, entityId: id, action } });
    expect([await count('order.cancelled'), await count('order.refunded')]).toEqual([1, 1]);
    expect(new Set(refund.mock.calls.map(([r]) => r.idempotencyKey))).toEqual(new Set([id])); // the provider refunds once per key
  });

  it('cancelling and handing over at the same moment: only one of them happens', async () => {
    const id = await place();
    await cook(id);
    const [cancelled, collected] = await Promise.all([cancel(id), call('post', `/v1/orders/${id}/complete`, kitchen)]);
    expect([cancelled.status, collected.status].filter((s) => s === 200)).toHaveLength(1);
    const { status, payment } = await stored(id);
    expect(status).toBe(cancelled.status === 200 ? 'cancelled' : 'completed');
    expect(payment?.refundedAt === null).toBe(status === 'completed');
  });

  it('a refund that fails is still owed, everyone is told, and trying again pays it', async () => {
    const id = await place();
    refund.mockRejectedValueOnce(new Error('provider down'));
    expect((await cancel(id).expect(200)).body.data).toMatchObject({ status: 'cancelled', cancellation: { refunded: false } });
    expect((await customerPage(id)).cancellation).toEqual({ reason: 'sold_out', refunded: false, heldOnly: false });
    expect((await board()).orders.map((o: { id: string }) => o.id)).not.toContain(id);
    expect((await cancel(id, admin).expect(200)).body.data.cancellation).toEqual({ reason: 'sold_out', refunded: true, heldOnly: false });
  });

  it('gives the collection time back', async () => {
    const where = { id: a.location.id };
    const collectionAt = '2026-12-15T17:30:00.000Z';
    await prisma.location.update({ where, data: { collectionMaxOrders: 1 } });
    const id = await place({ collectionAt });
    await checkout(body({ collectionAt })).expect(409);
    await cancel(id).expect(200);
    await checkout(body({ collectionAt })).expect(200);
    await prisma.location.update({ where, data: { collectionMaxOrders: null } });
  });

  it('gives points and the use of a code back, and stays in the customer’s list', async () => {
    const tenantId = a.tenant.id;
    await prisma.loyaltySettings.create({
      data: { tenantId, isActive: true, pointsPerPound: 10, rewardPoints: 100, rewardPence: 50, birthdayPercent: 0, birthdayDaysAround: 0, nthOrder: 5, nthOrderPercent: 0 },
    });
    await call('post', '/v1/discounts', admin, { code: 'ONCE', kind: 'amount', value: 100, minSpendPence: 500, firstDay: '2026-01-01', lastDay: null, maxUses: 1, maxUsesPerCustomer: null, hours: null, locationIds: [], isActive: true }).expect(201);
    const who = { name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url') };
    const token = (await call('post', `${shop()}/account/sign-up`, null, who).expect(201)).body.data.token as string;
    const balance = async () => (await call('get', `${shop()}/account/rewards`, token).expect(200)).body.data.balance;
    const first = await place({}, token);
    await cook(first);
    await step(first, 'complete');
    expect(await balance()).toBe(100);

    const second = await place({ usePoints: true, discountCode: 'ONCE', expectedTotalPence: 850 }, token);
    expect(await balance()).toBe(0);
    await checkout(body({ discountCode: 'ONCE', expectedTotalPence: 900 })).expect(409);
    await cancel(second).expect(200);
    expect(refund.mock.lastCall?.[0].amountPence).toBe(850); // what was paid, not the full price
    expect(await balance()).toBe(100);
    const other = await place({ discountCode: 'ONCE', expectedTotalPence: 900 });
    await checkout(body({ paymentToken: 'test_decline' }), token).expect(402);
    const { orders } = (await call('get', `${shop()}/account/orders`, token).expect(200)).body.data;
    expect(orders.map((o: { id: string; status: string }) => [o.id, o.status])).toEqual([[second, 'cancelled'], [first, 'completed']]);
    await cancel(other).expect(200);
  });

  it('checkout repeated after a cancellation gives that order, never "you haven’t been charged"', async () => {
    const order = body();
    const { id } = (await checkout(order).expect(200)).body.data;
    await cancel(id).expect(200);
    expect((await checkout(order).expect(200)).body.data).toMatchObject({ id, status: 'cancelled' });
  });

  it('an unpaid order has nothing to cancel, and a declined one nothing to refund', async () => {
    const declined = body({ paymentToken: 'test_decline' });
    await checkout(declined).expect(402);
    const { id } = await prisma.order.findFirstOrThrow({ where: { tenantId: a.tenant.id, idempotencyKey: declined.idempotencyKey } });
    expect((await cancel(id).expect(200)).body.data.cancellation).toBeNull();
    await prisma.order.update({ where: { id }, data: { status: 'pending_payment' } });
    await cancel(id).expect(409);
    expect(refund).not.toHaveBeenCalled();
  });

  it('the kitchen screen says for a while that an order being cooked was cancelled', async () => {
    const id = await place();
    const untouched = await place();
    await step(id, 'accept');
    await cancel(id).expect(200);
    await cancel(untouched).expect(200);
    now.mockReturnValue(new Date()); // the history carries the real time
    const shown = (await board()).cancelled.map((o: { id: string }) => o.id);
    expect(shown).toContain(id);
    expect(shown).not.toContain(untouched);
    now.mockReturnValue(new Date(Date.now() + 11 * 60_000));
    expect((await board()).cancelled).toEqual([]);
    now.mockReturnValue(NOW);
  });

  it('refuses unknown reasons, other tenants and signed-out callers', async () => {
    const id = await place();
    for (const bad of [{}, { reason: 'because' }, { ...SOLD_OUT, note: 'x' }]) await cancel(id, kitchen, bad).expect(400);
    await cancel(id, null).expect(401);
    await cancel(id, adminB).expect(404);
    expect((await stored(id)).status).toBe('placed');
    expect(refund).not.toHaveBeenCalled();
  });

  it('the database refuses a reason on an order that isn’t cancelled, and a refund of money never taken', async () => {
    const id = await place();
    await expect(prisma.order.update({ where: { id }, data: { cancelReason: 'other' } })).rejects.toThrow();
    await expect(prisma.payment.update({ where: { tenantId_orderId: { tenantId: a.tenant.id, orderId: id } }, data: { status: 'failed', refundedAt: NOW, refundReference: 'x' } })).rejects.toThrow();
  });
});
