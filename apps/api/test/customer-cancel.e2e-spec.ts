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
/** Who is asking: the checkout's key, or a customer's session. */
type Who = { key?: string; token?: string };

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const WHY = { reason: 'I chose the wrong day' };

describe('a customer cancels their order (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let driver: string;
  let kitchenB: string;
  let productId: string;
  let refund: MockInstance<PaymentProvider['refund']>;

  const call = (method: 'get' | 'post' | 'patch', path: string, { key, token }: Who = {}, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    if (key) req.set('X-Order-Key', key);
    return body ? req.send(body) : req;
  };
  const shop = (t = a) => `/v1/storefront/${t.tenant.slug}`;
  const place = async (token?: string) => {
    const key = randomUUID();
    const body = {
      idempotencyKey: key,
      customer: { name: 'Test Customer', phone: '07700 900123' },
      collectionAt: '2026-12-15T13:00:00.000Z',
      lines: [{ productId, optionIds: [], quantity: 1 }],
      expectedTotalPence: 1000,
      paymentToken: 'test_approve',
    };
    const { data } = (await call('post', `${shop()}/locations/main/orders`, { token }, body).expect(200)).body;
    expect(JSON.stringify(data)).not.toContain(key); // nobody learns it from us
    return { id: data.id as string, key };
  };
  const cancel = (id: string, who: Who) => call('post', `${shop()}/orders/${id}/cancel`, who);
  const ask = (id: string, who: Who, body: object = WHY) => call('post', `${shop()}/orders/${id}/cancel-request`, who, body);
  const decline = (id: string, token: string) => call('post', `/v1/orders/${id}/cancel-request/decline`, { token });
  const step = (id: string, name: string, data?: object) => call('post', `/v1/orders/${id}/${name}`, { token: kitchen }, data);
  const page = async (id: string, who: Who = {}) => (await call('get', `${shop()}/orders/${id}`, who).expect(200)).body.data;
  const stored = (id: string) => prisma.order.findUniqueOrThrow({ where: { id }, include: { payment: true, events: { orderBy: { id: 'asc' } }, cancelRequest: true } });
  const onBoard = async (id: string) => (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, { token: kitchen }).expect(200)).body.data.orders.find((o: { id: string }) => o.id === id);
  const signUp = async (t = a) => {
    const who = { name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url') };
    return (await call('post', `${shop(t)}/account/sign-up`, {}, who).expect(201)).body.data.token as string;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    refund = vi.spyOn(app.get(PaymentProvider), 'refund');
    a = await createTenant(prisma, 'selfcancel', ['Cancel Rice']);
    b = await createTenant(prisma, 'selfcancelother', []);
    const tenantId = a.tenant.id;
    const token = async (t: string, role: 'admin' | 'kitchen' | 'driver') => signIn(app, await createStaff(prisma, t, role));
    [admin, kitchen, driver, kitchenB] = await Promise.all([token(tenantId, 'admin'), token(tenantId, 'kitchen'), token(tenantId, 'driver'), token(b.tenant.id, 'kitchen')]);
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

  it('before the kitchen accepts: cancelled at once, with all the money back', async () => {
    const { id, key } = await place();
    expect((await page(id, { key })).yours).toEqual({ canCancel: true, canAsk: false, request: null });
    await cancel(id, { key }).expect(200);
    await cancel(id, { key }).expect(200); // a double tap
    expect(refund).toHaveBeenCalledExactlyOnceWith({ idempotencyKey: id, chargeReference: `simulated_${id}`, amountPence: 1000 });
    expect(await page(id, { key })).toMatchObject({ status: 'cancelled', cancellation: { reason: 'customer_asked', refunded: true }, yours: { canCancel: false, canAsk: false } });
    const { payment, events } = await stored(id);
    expect(payment?.refundedAt).toEqual(NOW);
    expect(events.at(-1)).toMatchObject({ fromStatus: 'placed', toStatus: 'cancelled', actorUserId: null });
    expect((await call('get', `/v1/orders/${id}`, { token: admin }).expect(200)).body.data.history.at(-1)).toMatchObject({ status: 'cancelled', by: null });
    expect(await onBoard(id)).toBeUndefined();
    await step(id, 'accept').expect(409);
  });

  it('a refund that fails is still owed, and another tap pays it', async () => {
    const { id, key } = await place();
    refund.mockRejectedValueOnce(new Error('provider down'));
    await cancel(id, { key }).expect(200);
    expect((await page(id)).cancellation.refunded).toBe(false);
    await cancel(id, { key }).expect(200);
    expect((await page(id)).cancellation.refunded).toBe(true);
  });

  it('only who placed it: the link alone, another order’s key, or another account is not enough', async () => {
    const mine = await signUp();
    const { id, key } = await place(mine);
    const others: Who[] = [{}, { key: randomUUID() }, { key: (await place()).key }, { key: id }, { token: await signUp() }, { token: await signUp(b) }, { token: kitchen }];
    for (const who of others) {
      expect((await page(id, who)).yours).toBeNull();
      expect((await cancel(id, who).expect(403)).body.error.code).toBe('not_your_order');
      await ask(id, who).expect(403);
    }
    // Another shop doesn't have this order at all, whatever they know.
    for (const what of ['cancel', 'cancel-request']) await call('post', `${shop(b)}/orders/${id}/${what}`, { key, token: mine }, WHY).expect(404);
    expect((await stored(id)).status).toBe('placed');
    // On another phone, signed in to the account that ordered.
    expect((await page(id, { token: mine })).yours).toMatchObject({ canCancel: true });
    await cancel(id, { token: mine }).expect(200);
    // A guest's order belongs to no account.
    await cancel((await place()).id, { token: mine }).expect(403);
  });

  it('the kitchen accepts at the same moment: only one of them wins, and the other is told', async () => {
    for (let i = 0; i < 6; i++) {
      const { id, key } = await place();
      const [cancelled, accepted] = await Promise.all([cancel(id, { key }), step(id, 'accept')]);
      expect([cancelled.status, accepted.status].toSorted((x, y) => x - y)).toEqual([200, 409]);
      const { status, payment } = await stored(id);
      expect(status).toBe(cancelled.status === 200 ? 'cancelled' : 'accepted');
      expect(payment?.refundedAt === null).toBe(status === 'accepted');
      if (cancelled.status === 409) expect(cancelled.body.error.code).toBe('already_accepted');
      else expect(accepted.body.error.message).toBe('This order was cancelled.');
    }
  });

  it('after accepting: they ask once, the kitchen sees why, and says no', async () => {
    const { id, key } = await place();
    expect((await ask(id, { key }).expect(409)).body.error.message).toContain('still cancel it yourself');
    await step(id, 'accept').expect(200);
    await cancel(id, { key }).expect(409);
    expect((await page(id, { key })).yours).toEqual({ canCancel: false, canAsk: true, request: null });
    for (const body of [{}, { reason: '  ' }, { reason: 'x'.repeat(201) }, { ...WHY, extra: 1 }]) await ask(id, { key }, body).expect(400);
    await decline(id, kitchen).expect(409); // nobody asked yet

    await Promise.all([ask(id, { key }).expect(200), ask(id, { key }).expect(200)]);
    await ask(id, { key }, { reason: 'Something else now' }).expect(409);
    expect((await page(id, { key })).yours).toEqual({ canCancel: false, canAsk: false, request: { declined: false } });
    expect(JSON.stringify(await page(id))).not.toContain(WHY.reason); // a friend with the link
    expect((await onBoard(id)).cancelRequest).toEqual({ ...WHY, at: NOW.toISOString(), declined: false });

    await decline(id, driver).expect(403);
    await call('post', `/v1/orders/${id}/cancel-request/decline`).expect(401);
    await decline(id, kitchenB).expect(404);
    expect((await decline(id, kitchen).expect(200)).body.data.cancelRequest.declined).toBe(true);
    await decline(id, admin).expect(200); // already said
    expect((await page(id, { key })).yours).toEqual({ canCancel: false, canAsk: false, request: { declined: true } });
    expect((await stored(id)).status).toBe('accepted');
    expect(refund).not.toHaveBeenCalled();
    const audit = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: id, action: 'order.cancel_request_declined' } });
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(WHY.reason);
  });

  it('the kitchen says yes by cancelling the order, also after a no', async () => {
    const { id, key } = await place();
    await step(id, 'accept').expect(200);
    await ask(id, { key }).expect(200);
    await decline(id, kitchen).expect(200);
    const { data } = (await step(id, 'cancel', { reason: 'customer_asked' }).expect(200)).body;
    expect(data).toMatchObject({ status: 'cancelled', cancellation: { refunded: true }, cancelRequest: WHY });
    expect(await page(id, { key })).toMatchObject({ status: 'cancelled', cancellation: { reason: 'customer_asked', refunded: true } });
    await decline(id, kitchen).expect(409);
  });

  it('not once a driver has it, or it is handed over', async () => {
    for (const status of ['out_for_delivery', 'completed'] as const) {
      const { id, key } = await place();
      const delivery = {
        fulfilment: 'delivery', deliverFrom: new Date('2026-12-15T13:10:00Z'), deliverUntil: new Date('2026-12-15T13:30:00Z'), deliveryLine1: '2 Example Road', deliveryCity: 'Testville',
        deliveryPostcode: 'WA14 1AB', deliveryFeePence: 0, deliveryVatRateBps: 2000,
      } as const;
      await prisma.order.update({ where: { id }, data: { status, ...(status === 'out_for_delivery' && delivery) } });
      expect((await page(id, { key })).yours).toEqual({ canCancel: false, canAsk: false, request: null });
      await cancel(id, { key }).expect(409);
      expect((await ask(id, { key }).expect(409)).body.error.message).toContain('any more');
    }
  });

  it('a kitchen that accepts automatically: never by themselves, but they can ask', async () => {
    await prisma.location.update({ where: { id: a.location.id }, data: { autoAccept: true } });
    const { id, key } = await place();
    await prisma.location.update({ where: { id: a.location.id }, data: { autoAccept: false } });
    await cancel(id, { key }).expect(409);
    await ask(id, { key }).expect(200);
  });

  it('shows the kitchen’s number, which admins set', async () => {
    const { id } = await place();
    expect((await page(id)).location.phone).toBeNull();
    const save = (phone: string, token = admin) => call('patch', `/v1/locations/${a.location.id}`, { token }, { phone });
    await save('0161 496 0100', kitchen).expect(403);
    for (const bad of ['call us', '12345']) await save(bad).expect(400);
    await save(' 0161  496 0100 ').expect(200);
    expect((await page(id)).location.phone).toBe('0161 496 0100');
    await save('').expect(200);
    expect((await page(id)).location.phone).toBeNull();
  });
});
