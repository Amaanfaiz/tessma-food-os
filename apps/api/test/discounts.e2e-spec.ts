import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import { PENDING_HOLD_MINUTES } from '../src/collection/collection.service.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-07-14T23:30:00Z'); // 00:30 on 15 July in London
const SLOT = '2026-07-15T11:00:00.000Z';

describe('discount codes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clock: MockInstance<Clock['now']>;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  let burger: string; // 1000, 20% VAT
  let water: string; // 333, no VAT, another brand

  const server = () => request(app.getHttpServer());
  const call = (method: 'get' | 'post' | 'put', path: string, token: string | null, body?: object) => {
    const req = server()[method](`/v1/discounts${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const settings = (over: object = {}) => ({
    kind: 'percent', value: 10, minSpendPence: 0, firstDay: '2026-07-15', lastDay: null, maxUses: null, maxUsesPerCustomer: null, hours: null, locationIds: [], isActive: true, ...over,
  });
  let made = 0;
  const create = async (over: object = {}) => {
    const res = await call('post', '', admin, { code: `CODE${++made}`, ...settings(over) }).expect(201);
    return res.body.data as { id: string; code: string };
  };
  const lines = () => [
    { productId: burger, optionIds: [], quantity: 2 },
    { productId: water, optionIds: [], quantity: 1 },
  ]; // 2333
  const shop = (t: Tenant) => `/v1/storefront/${t.tenant.slug}`;
  const price = async (discountCode?: string, t = a) =>
    (await server().post(`${shop(t)}/locations/main/basket`).send({ lines: t === a ? lines() : [], discountCode }).expect(200)).body.data;
  const order = (discountCode: string | undefined, expectedTotalPence: number, over: object = {}) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' },
    collectionAt: SLOT,
    lines: lines(),
    discountCode,
    expectedTotalPence,
    paymentToken: 'test_approve',
    ...over,
  });
  const checkout = (body: object) => server().post(`${shop(a)}/locations/main/orders`).send(body);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    clock = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'promo', ['Promo Burgers', 'Promo Drinks']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const tenantId = a.tenant.id;
    const dish = async (brand: number, name: string, pricePence: number, rateBps: number) => {
      const brandId = a.brands[brand].id;
      const rate = await prisma.taxRate.create({ data: { tenantId, name, rateBps } });
      const category = await prisma.category.create({ data: { tenantId, brandId, name } });
      return (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] } })).id;
    };
    burger = await dish(0, 'Burger', 1000, 2000);
    water = await dish(1, 'Water', 333, 0);
    await prisma.openingHours.create({ data: { tenantId, locationId: a.location.id, weekday: 3, opensMinute: 600, closesMinute: 1200 } });
  });
  afterEach(() => {
    clock.mockReturnValue(NOW);
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('managing codes', () => {
    it('admins create and change them, audited; the code itself can’t change', async () => {
      const res = await call('post', '', admin, { code: ' welcome10 ', ...settings({ maxUses: 5 }) }).expect(201);
      expect(res.body.data).toMatchObject({ code: 'WELCOME10', ...settings({ maxUses: 5 }), status: 'active', timesUsed: 0, givenPence: 0 });
      const { id } = res.body.data;
      const change = settings({ kind: 'amount', value: 300, minSpendPence: 1500, lastDay: '2026-07-20', isActive: false });
      expect((await call('put', `/${id}`, admin, change).expect(200)).body.data).toMatchObject({ code: 'WELCOME10', ...change, status: 'off' });
      await call('put', `/${id}`, admin, { ...change, code: 'OTHER' }).expect(400);
      expect((await call('get', '', admin).expect(200)).body.data.map((d: { code: string }) => d.code)).toEqual(['WELCOME10']);
      const events = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: id }, orderBy: { id: 'asc' } });
      expect(events.map((e) => e.action)).toEqual(['discount.created', 'discount.updated']);
      expect((await call('post', '', admin, { code: 'Welcome10', ...settings() }).expect(409)).body.error.message).toBe('This code already exists.');
    });

    it('401 signed out, 403 for kitchen staff, 404 for another tenant', async () => {
      const { id, code } = await create();
      for (const [token, status] of [[null, 401], [kitchen, 403], [adminB, 404]] as const) {
        await call('get', `/${id}`, token).expect(status);
        await call('put', `/${id}`, token, settings({ value: 99 })).expect(status);
        if (status !== 404) {
          await call('get', '', token).expect(status);
          await call('post', '', token, { code: 'SNEAKY', ...settings() }).expect(status);
        }
      }
      expect((await call('get', '', adminB).expect(200)).body.data).toEqual([]);
      expect((await call('get', `/${id}`, admin).expect(200)).body.data.value).toBe(10);
      await call('post', '', adminB, { code, ...settings({ value: 50 }) }).expect(201); // the same code in two shops
      expect((await price(code)).discountPence).toBe(233);
    });

    it.each([
      ['code', { code: 'A B' }],
      ['code', { code: 'AB' }],
      ['value', { value: 0 }],
      ['value', { value: 100 }],
      ['value', { value: 10.5 }],
      ['value', { kind: 'amount', value: 0, minSpendPence: 100 }],
      ['minSpendPence', { kind: 'amount', value: 500, minSpendPence: 500 }],
      ['minSpendPence', { minSpendPence: -1 }],
      ['lastDay', { lastDay: '2026-07-14' }],
      ['firstDay', { firstDay: '2026-02-30' }],
      ['maxUses', { maxUses: 0 }],
      ['maxUsesPerCustomer', { maxUsesPerCustomer: 0 }],
      ['maxUsesPerCustomer', { maxUsesPerCustomer: undefined }],
      ['hours', { hours: { from: '21:00', until: '17:00' } }],
      ['hours', { hours: undefined }],
      ['locationIds', { locationIds: undefined }],
    ])('refuses an impossible %s: %o', async (path, over) => {
      const res = await call('post', '', admin, { code: 'BROKEN', ...settings(over), ...over }).expect(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual([path]);
    });
  });

  describe('in the basket', () => {
    it('takes it off, however it is typed; VAT follows', async () => {
      const { code } = await create();
      const basket = await price(` ${code.toLowerCase()} `);
      expect(basket).toMatchObject({ subtotalPence: 2333, discount: { code, problem: null }, discountPence: 233, totalPence: 2100, vatPence: 300 });
      expect(basket.lines.map((l: { discountPence: number }) => l.discountPence)).toEqual([199, 34]);
      expect(await price()).toMatchObject({ discount: null, totalPence: 2333, vatPence: 333 });
    });

    it('starts and ends by the kitchen’s calendar', async () => {
      const today = await create({ firstDay: '2026-07-15', lastDay: '2026-07-15' });
      expect((await price(today.code)).discountPence).toBe(233);
      clock.mockReturnValue(new Date('2026-07-14T22:59:00Z')); // 23:59 the day before
      expect((await price(today.code)).discount.problem).toBe('This code isn’t valid.');
      clock.mockReturnValue(new Date('2026-07-15T23:00:00Z')); // midnight
      expect((await price(today.code)).discount.problem).toBe('This code has ended.');
    });

    it('works only in its hours, by the kitchen’s clock, also at checkout', async () => {
      const { id, code } = await create({ hours: { from: '00:15', until: '01:00' } });
      expect((await call('get', `/${id}`, admin)).body.data.hours).toEqual({ from: '00:15', until: '01:00' });
      expect((await price(code)).discountPence).toBe(233); // 00:30
      clock.mockReturnValue(new Date('2026-07-15T00:00:00Z')); // 01:00
      expect((await price(code)).discount.problem).toBe('This code works from 00:15 to 01:00.');
      expect((await checkout(order(code, 2100)).expect(409)).body.error.code).toBe('basket_changed');
      await call('put', `/${id}`, admin, settings()).expect(200);
      expect((await price(code)).discountPence).toBe(233);
    });

    it('works only at its kitchens, of this shop', async () => {
      const elsewhere = await prisma.location.create({ data: { tenantId: a.tenant.id, companyId: a.location.companyId, name: 'Elsewhere Kitchen', slug: 'elsewhere', addressLine1: '1 Test Street', city: 'Testtown', postcode: a.location.postcode } });
      const { id, code } = await create({ locationIds: [elsewhere.id] });
      const basket = await price(code);
      expect([basket.discount.problem, basket.totalPence]).toEqual(['This code only works at Elsewhere Kitchen.', 2333]);
      await call('put', `/${id}`, admin, settings({ locationIds: [elsewhere.id, a.location.id] })).expect(200);
      expect((await price(code)).discountPence).toBe(233);
      expect((await call('get', `/${id}`, admin)).body.data.locationNames).toContain('Elsewhere Kitchen');
      const other = await call('put', `/${id}`, admin, settings({ locationIds: [b.location.id] })).expect(400);
      expect(other.body.error.details[0].path).toBe('locationIds');
      expect((await call('get', `/${id}`, admin)).body.data.locationIds).toHaveLength(2); // nothing changed
    });

    it('unknown, switched off and odd codes all get the same answer', async () => {
      const off = await create({ isActive: false });
      for (const code of ['NOSUCHCODE', off.code, 'x', 'ÀÉ', '\u0000abc', "' OR 1=1"]) {
        const basket = await price(code);
        expect([code, basket.discount.problem, basket.totalPence, basket.canCheckout]).toEqual([code, 'This code isn’t valid.', 2333, true]);
      }
      expect((await price('  ')).discount).toBeNull();
    });
  });

  describe('at checkout', () => {
    it('charges the lower total and stores what was taken off, per dish', async () => {
      const { id, code } = await create({ kind: 'amount', value: 500, minSpendPence: 2000 });
      const res = await checkout(order(code, 1833)).expect(200);
      expect(res.body.data).toMatchObject({ status: 'placed', subtotalPence: 2333, discount: { code, amountPence: 500 }, totalPence: 1833 });
      const stored = await prisma.order.findUniqueOrThrow({ where: { id: res.body.data.id }, include: { lines: { orderBy: { id: 'asc' } }, payment: true } });
      expect(stored).toMatchObject({ discountId: id, discountPence: 500, payment: { amountPence: 1833, status: 'succeeded' } });
      expect(stored.lines.map((l) => [l.lineTotalPence, l.discountPence])).toEqual([[2000, 428], [333, 72]]);
      expect(stored.vatPence).toBe(262); // (2000 − 428) / 6

      const detail = await server().get(`/v1/orders/${stored.id}`).set('Authorization', `Bearer ${admin}`).expect(200);
      expect(detail.body.data).toMatchObject({ subtotalPence: 2333, discount: { code, amountPence: 500 }, totalPence: 1833 });
      await call('put', `/${id}`, admin, settings({ value: 50 })).expect(200); // later changes leave the order alone
      expect((await server().get(`${shop(a)}/orders/${stored.id}`).expect(200)).body.data.totalPence).toBe(1833);
      expect((await call('get', `/${id}`, admin)).body.data).toMatchObject({ timesUsed: 1, givenPence: 500 });
    });

    it('the sales figures count what customers paid, and the brands still add up to it', async () => {
      const report = async () => (await server().get('/v1/reports/sales?days=1').set('Authorization', `Bearer ${admin}`).expect(200)).body.data;
      await prisma.order.updateMany({ where: { tenantId: a.tenant.id }, data: { createdAt: NOW } });
      const { totals, brands, products } = await report();
      const sum = (rows: { salesPence: number }[]) => rows.reduce((n, r) => n + r.salesPence, 0);
      expect(totals).toMatchObject({ salesPence: 1833, discountPence: 500 });
      expect([sum(brands), sum(products)]).toEqual([1833, 1833]);
    });

    it('orders nothing when the total isn’t the one the customer saw', async () => {
      const { id, code } = await create();
      expect((await checkout(order(code, 1)).expect(409)).body.error.code).toBe('basket_changed'); // a made-up total
      await call('put', `/${id}`, admin, settings({ isActive: false })).expect(200);
      const late = order(code, 2100);
      expect((await checkout(late).expect(409)).body.error.code).toBe('basket_changed'); // switched off meanwhile
      expect(await prisma.order.count({ where: { idempotencyKey: late.idempotencyKey } })).toBe(0);
      // Having seen the full price and the reason, they can still order.
      expect((await checkout(order(code, 2333)).expect(200)).body.data).toMatchObject({ discount: null, totalPence: 2333 });
    });

    it('the last use goes to one of two customers, and sending twice uses it once', async () => {
      const { id, code } = await create({ maxUses: 1 });
      const first = order(code, 2100);
      const second = order(code, 2100);
      const all = await Promise.all([first, second, first, second].map((body) => checkout(body)));
      const statuses = all.map((r) => r.status);
      expect(statuses.toSorted((x, y) => x - y)).toEqual([200, 200, 409, 409]);
      expect(statuses[0]).toBe(statuses[2]); // the same request twice gets the same answer
      expect((await price(code)).discount.problem).toBe('This code has been used up.');
      expect((await call('get', `/${id}`, admin)).body.data).toMatchObject({ timesUsed: 1, status: 'used_up' });
    });

    describe('with a limit for each customer', () => {
      const join = async (): Promise<string> => {
        const who = { name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url') };
        return (await server().post(`${shop(a)}/account/sign-up`).send(who).expect(201)).body.data.token;
      };
      const as = (token: string) => ({
        problem: async (discountCode: string) => (await server().post(`${shop(a)}/locations/main/basket`).set('Authorization', `Bearer ${token}`).send({ lines: lines(), discountCode }).expect(200)).body.data.discount.problem,
        buy: (body: object) => checkout(body).set('Authorization', `Bearer ${token}`),
      });

      it('a guest is asked to sign in, and can still order at the full price', async () => {
        const { code } = await create({ maxUsesPerCustomer: 1 });
        expect((await price(code)).discount).toEqual({ code, problem: 'Sign in to use this code.', needsAccount: true });
        expect((await checkout(order(code, 2100)).expect(409)).body.error.code).toBe('basket_changed');
        await checkout(order(code, 2333)).expect(200);
      });

      it('once each: also with two orders at the same moment, and someone else still can', async () => {
        const { id, code } = await create({ maxUsesPerCustomer: 1 });
        const [one, two] = [as(await join()), as(await join())];
        const statuses = (await Promise.all([one.buy(order(code, 2100)), one.buy(order(code, 2100))])).map((r) => r.status);
        expect(statuses.toSorted((x, y) => x - y)).toEqual([200, 409]);
        expect(await one.problem(code)).toBe('You’ve already used this code.');
        expect(await two.problem(code)).toBeNull();
        await two.buy(order(code, 2100)).expect(200);
        expect((await call('get', `/${id}`, admin)).body.data).toMatchObject({ timesUsed: 2, status: 'active', maxUsesPerCustomer: 1 });
      });

      it('a number of times; a cancelled order gives its use back', async () => {
        const { code } = await create({ maxUsesPerCustomer: 2 });
        const me = as(await join());
        const first = (await me.buy(order(code, 2100)).expect(200)).body.data.id;
        expect(await me.problem(code)).toBeNull();
        await me.buy(order(code, 2100, { paymentToken: 'test_decline' })).expect(402); // doesn't count
        await me.buy(order(code, 2100)).expect(200);
        expect(await me.problem(code)).toBe('You’ve used this code 2 times, so it’s used up for you.');
        await server().post(`/v1/orders/${first}/cancel`).set('Authorization', `Bearer ${admin}`).send({ reason: 'sold_out' }).expect(200);
        expect(await me.problem(code)).toBeNull();
      });
    });

    it('a declined payment gives the use back; an unfinished one holds it for a few minutes', async () => {
      const { code } = await create({ maxUses: 1 });
      await checkout(order(code, 2100, { paymentToken: 'test_decline' })).expect(402);
      const { id } = (await checkout(order(code, 2100)).expect(200)).body.data;
      await prisma.order.update({ where: { id }, data: { status: 'pending_payment', createdAt: NOW } });
      expect((await price(code)).discountPence).toBe(0);
      clock.mockReturnValue(new Date(NOW.getTime() + PENDING_HOLD_MINUTES * 60_000 + 1));
      expect((await price(code)).discountPence).toBe(233);
    });
  });
});
