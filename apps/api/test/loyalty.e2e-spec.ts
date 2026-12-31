import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Method = 'get' | 'post' | 'put';

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const SLOT = '2026-12-15T13:00:00.000Z';
const RULES = { isActive: true, pointsPerPound: 10, rewardPoints: 100, rewardPence: 50, birthdayPercent: 10, birthdayDaysAround: 1, nthOrder: 3, nthOrderPercent: 5 };

describe('loyalty (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  let productId: string;
  let now: MockInstance<Clock['now']>;

  const call = (method: Method, path: string, token?: string, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const shop = (t: Tenant = a) => `/v1/storefront/${t.tenant.slug}`;
  const join = async (birthday: { day: number; month: number } | null = null, t: Tenant = a) => {
    const who = { name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url') };
    const { token, customer } = (await call('post', `${shop(t)}/account/sign-up`, undefined, who).expect(201)).body.data;
    if (birthday) await call('put', `${shop(t)}/account`, token, { name: who.name, phone: null, birthday }).expect(200);
    return { ...who, token: token as string, id: customer.id as string };
  };
  const setRules = (over: object = {}) => call('put', '/v1/loyalty', admin, { ...RULES, ...over }).expect(200);
  const lines = (quantity: number) => [{ productId, optionIds: [], quantity }];
  /** Dishes cost £10.00 each. */
  const price = async (token?: string, over: object = {}) => (await call('post', `${shop()}/locations/main/basket`, token, { lines: lines(1), ...over }).expect(200)).body.data;
  const checkout = (token: string | undefined, expectedTotalPence: number, over: object = {}) =>
    call('post', `${shop()}/locations/main/orders`, token, {
      idempotencyKey: randomUUID(),
      customer: { name: 'Test Customer', phone: '07700 900123' },
      collectionAt: SLOT,
      lines: lines(1),
      expectedTotalPence,
      paymentToken: 'test_approve',
      ...over,
    });
  const step = (id: string, path: string, body?: object) => call('post', `/v1/orders/${id}/${path}`, admin, body).expect(200);
  const collect = async (id: string) => {
    await step(id, 'accept');
    const lineIds = (await prisma.orderLine.findMany({ where: { orderId: id }, select: { id: true } })).map((l) => l.id);
    await step(id, 'prep', { lineIds, to: 'ready' });
    await step(id, 'complete');
  };
  const buy = async (token: string, total: number, over: object = {}) => (await checkout(token, total, over).expect(200)).body.data;
  const rewards = async (token: string) => (await call('get', `${shop()}/account/rewards`, token).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'loyal', ['Loyal Rice']);
    b = await createTenant(prisma, 'other', []);
    const tenantId = a.tenant.id;
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const hours = [{ weekday: 2, opens: '11:00', closes: '14:00' }];
    await call('put', `/v1/locations/${a.location.id}/collection-settings`, admin, { leadMinutes: 20, slotMinutes: 30, daysAhead: 1, maxOrders: null, busy: null, hours }).expect(200);
    const brandId = a.brands[0].id;
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Rice' } });
    productId = (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } })).id;
  });
  beforeEach(async () => {
    await setRules();
  });
  afterEach(() => {
    now.mockReturnValue(NOW);
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('rules', () => {
    it('are for admins of the same shop only, start switched off, and are in the activity log', async () => {
      await call('get', '/v1/loyalty').expect(401);
      for (const method of ['get', 'put'] as const) await call(method, '/v1/loyalty', kitchen, method === 'put' ? RULES : undefined).expect(403);
      const customer = await join();
      await call('get', '/v1/loyalty', customer.token).expect(401);
      expect((await call('get', '/v1/loyalty', adminB).expect(200)).body.data).toMatchObject({ isActive: false, pointsPerPound: 10, nthOrder: 5 });
      expect((await setRules({ pointsPerPound: 20 })).body.data).toEqual({ ...RULES, pointsPerPound: 20 });
      const { events } = (await call('get', '/v1/audit-events?area=discounts', admin).expect(200)).body.data;
      expect(events[0]).toMatchObject({ action: 'loyalty.updated', changes: { pointsPerPound: 20 } });
      expect((await call('get', '/v1/loyalty', adminB).expect(200)).body.data.pointsPerPound).toBe(10);
    });

    it.each([
      ['pointsPerPound', 0], ['rewardPoints', 1.5], ['rewardPence', 0], ['birthdayPercent', 51], ['birthdayDaysAround', 8], ['nthOrder', 1], ['nthOrderPercent', -1], ['isActive', 'yes'],
    ])('refuse %s = %s', async (field, value) => {
      const res = await call('put', '/v1/loyalty', admin, { ...RULES, [field]: value }).expect(400);
      expect(res.body.error.details[0].path).toBe(field);
    });

    it('tell anyone what joining brings, each shop its own, and only what is switched on', async () => {
      const perks = async (t: Tenant) => (await call('get', `${shop(t)}/perks`).expect(200)).body.data;
      expect(await perks(a)).toEqual({ pointsPerPound: 10, birthdayPercent: 10, nthOrder: { every: 3, percent: 5 } });
      expect(await perks(b)).toBeNull();
      await setRules({ birthdayPercent: 0, nthOrderPercent: 0 });
      expect(await perks(a)).toEqual({ pointsPerPound: 10, birthdayPercent: null, nthOrder: null });
      await setRules({ isActive: false });
      expect(await perks(a)).toBeNull();
      await call('get', '/v1/storefront/no-such-shop/perks').expect(404);
    });

    it('refuse to give away more than half of the spending', async () => {
      const res = await call('put', '/v1/loyalty', admin, { ...RULES, rewardPoints: 1 }).expect(400);
      expect(res.body.error.details[0].path).toBe('rewardPence');
    });

    it('switched off: nothing is earned, offered or used, and it all comes back later', async () => {
      const who = await join();
      await collect((await buy(who.token, 1000)).id);
      await setRules({ isActive: false });
      expect(await price(who.token, { usePoints: true })).toMatchObject({ offer: null, points: null, pointsToEarn: 0, totalPence: 1000 });
      expect(await rewards(who.token)).toBeNull();
      expect((await buy(who.token, 1000)).pointsEarned).toBe(0);
      await setRules();
      expect(await rewards(who.token)).toMatchObject({ balance: 100 });
    });
  });

  it('points are theirs once collected, and take money off when they choose to', async () => {
    const who = await join();
    const first = await buy(who.token, 1000);
    expect(first).toMatchObject({ pointsEarned: 100, rewardsPence: 0 });
    expect(await rewards(who.token)).toMatchObject({ balance: 0, rewardPoints: 100, rewardPence: 50 });
    await collect(first.id);
    expect((await rewards(who.token)).balance).toBe(100);

    expect(await price(who.token)).toMatchObject({ totalPence: 1000, points: { balance: 100, canUse: 100, canUsePence: 50, used: 0 } });
    expect(await price(who.token, { usePoints: true })).toMatchObject({ totalPence: 950, points: { used: 100, amountPence: 50 }, pointsToEarn: 95 });
    const second = await buy(who.token, 950, { usePoints: true });
    expect(second).toMatchObject({ rewardsPence: 50, totalPence: 950, pointsEarned: 95 });
    expect(second).not.toHaveProperty('offer'); // the link may be shared
    expect((await rewards(who.token)).balance).toBe(0); // used straight away, earned later
    const row = await prisma.order.findUniqueOrThrow({ where: { tenantId_id: { tenantId: a.tenant.id, id: second.id } }, include: { lines: true, payment: true } });
    expect(row.payment?.amountPence).toBe(950);
    expect(row.lines[0]).toMatchObject({ lineTotalPence: 1000, discountPence: 50 });
    expect((await call('get', `/v1/orders/${second.id}`, admin).expect(200)).body.data).toMatchObject({ subtotalPence: 1000, rewardsPence: 50, totalPence: 950 });
    const { orders } = (await call('get', `${shop()}/account/orders`, who.token).expect(200)).body.data;
    expect(orders[0]).toMatchObject({ pointsUsed: 100, pointsEarned: 95 });
  });

  it('an undone or cancelled order takes back what it earned, returns what it used, and stops counting', async () => {
    const who = await join();
    const first = await buy(who.token, 1000);
    await collect(first.id);
    const second = await buy(who.token, 950, { usePoints: true });
    expect(await rewards(who.token)).toMatchObject({ balance: 0, nthOrder: { ordersToGo: 1 } });

    await step(first.id, 'undo', { step: 'complete' }); // handed over by mistake
    expect((await rewards(who.token)).balance).toBe(-100); // already spent
    expect(await price(who.token, { usePoints: true })).toMatchObject({ points: { balance: -100, canUse: 0, used: 0 } });
    await step(first.id, 'complete');
    expect((await rewards(who.token)).balance).toBe(0);

    // There is no cancel button yet; this is what one will do.
    await prisma.order.update({ where: { tenantId_id: { tenantId: a.tenant.id, id: second.id } }, data: { status: 'cancelled' } });
    expect(await rewards(who.token)).toMatchObject({ balance: 100, nthOrder: { ordersToGo: 2 } });
    await prisma.order.update({ where: { tenantId_id: { tenantId: a.tenant.id, id: first.id } }, data: { status: 'cancelled' } });
    expect(await rewards(who.token)).toMatchObject({ balance: 0, nthOrder: { ordersToGo: 3 } });
  });

  it('every nth order costs less by itself; a declined payment uses nothing up', async () => {
    const who = await join();
    for (const total of [1000, 1000]) await buy(who.token, total);
    expect(await price(who.token)).toMatchObject({ offer: { kind: 'nth_order', percent: 5, amountPence: 50 }, totalPence: 950 });
    expect((await checkout(who.token, 1000).expect(409)).body.error.code).toBe('basket_changed');
    await checkout(who.token, 950, { paymentToken: 'test_decline' }).expect(402);
    expect((await rewards(who.token)).offer).toEqual({ kind: 'nth_order', percent: 5 });
    await buy(who.token, 950);
    expect(await price(who.token)).toMatchObject({ offer: null, totalPence: 1000 });
  });

  it('a birthday takes 10% off once a year, and not twice by moving the date', async () => {
    const who = await join({ day: 16, month: 12 }); // tomorrow
    expect(await price(who.token)).toMatchObject({ offer: { kind: 'birthday', percent: 10, amountPence: 100 }, totalPence: 900 });
    await buy(who.token, 900);
    expect((await price(who.token)).offer).toBeNull();
    await call('put', `${shop()}/account`, who.token, { name: 'X', phone: null, birthday: { day: 15, month: 12 } }).expect(200);
    expect((await price(who.token)).offer).toBeNull();
    const later = await join({ day: 18, month: 12 });
    expect((await price(later.token)).offer).toBeNull();
    now.mockReturnValue(new Date('2027-12-15T12:00:00Z'));
    expect((await price(who.token)).offer).toMatchObject({ kind: 'birthday' });
  });

  it('works together with a discount code', async () => {
    const settings = { kind: 'percent', value: 20, minSpendPence: 0, firstDay: '2026-01-01', lastDay: null, maxUses: null, maxUsesPerCustomer: null, hours: null, locationIds: [], isActive: true };
    await call('post', '/v1/discounts', admin, { code: 'TWENTY', ...settings }).expect(201);
    const who = await join({ day: 15, month: 12 });
    expect(await price(who.token, { discountCode: 'twenty' })).toMatchObject({ discountPence: 200, offer: { amountPence: 80 }, totalPence: 720, vatPence: 120 });
    const givenAway = async () => {
      now.mockReturnValue(new Date()); // orders carry the real time
      const { totals } = (await call('get', '/v1/reports/sales?days=7', admin).expect(200)).body.data;
      now.mockReturnValue(NOW);
      return totals.discountPence as number;
    };
    const before = await givenAway();
    const order = await buy(who.token, 720, { discountCode: 'twenty' });
    expect((await givenAway()) - before).toBe(280);
    expect(order).toMatchObject({ subtotalPence: 1000, discount: { code: 'TWENTY', amountPence: 200 }, rewardsPence: 80, totalPence: 720 });
  });

  it('the same points can’t pay for two orders at once, nor can one offer', async () => {
    await setRules({ nthOrderPercent: 0 }); // or the second one costs the same for another reason
    const saver = await join();
    await collect((await buy(saver.token, 1000)).id);
    const both = await Promise.all([1, 2].map(() => checkout(saver.token, 950, { usePoints: true })));
    expect(both.filter((r) => r.status === 200)).toHaveLength(1);
    expect(both.filter((r) => r.status === 409)).toHaveLength(1);
    expect((await rewards(saver.token)).balance).toBe(0);

    await setRules();
    const regular = await join();
    for (const total of [1000, 1000]) await buy(regular.token, total);
    const third = await Promise.all([1, 2].map(() => checkout(regular.token, 950)));
    expect(third.filter((r) => r.status === 200)).toHaveLength(1);
    expect(third.filter((r) => r.status === 409)).toHaveLength(1);
  });

  it('a repeated checkout gives the same order and uses the points once', async () => {
    const who = await join();
    await collect((await buy(who.token, 1000)).id);
    const same = { usePoints: true, idempotencyKey: randomUUID() };
    const answers = await Promise.all([1, 2, 3].map(() => checkout(who.token, 950, same)));
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(new Set(answers.map((r) => r.body.data.id)).size).toBe(1);
    expect((await rewards(who.token)).balance).toBe(0);
  });

  it('a guest gets nothing but sees what an account would earn; rewards are private', async () => {
    expect(await price(undefined, { usePoints: true })).toMatchObject({ offer: null, points: null, pointsToEarn: 100, totalPence: 1000 });
    expect((await checkout(undefined, 1000).expect(200)).body.data.pointsEarned).toBe(0);
    await call('get', `${shop()}/account/rewards`).expect(401);
    await call('get', `${shop()}/account/rewards`, admin).expect(401);
    const elsewhere = await join(null, b);
    await call('get', `${shop()}/account/rewards`, elsewhere.token).expect(401);
    expect((await price(elsewhere.token)).points).toBeNull(); // a guest here
  });

  it('placed orders keep the points they were promised when the rules change', async () => {
    const who = await join();
    const order = await buy(who.token, 1000);
    await setRules({ pointsPerPound: 1 });
    await collect(order.id);
    expect((await rewards(who.token)).balance).toBe(100);
  });
});
