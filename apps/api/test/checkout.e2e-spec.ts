import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, beforeEach, vi, type MockInstance } from 'vitest';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import { Clock } from '../src/common/clock.js';
import { PENDING_HOLD_MINUTES } from '../src/collection/collection.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const SLOT = '2026-12-15T13:00:00.000Z';

describe('collection times and checkout (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let payments: PaymentProvider;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  const ids: Record<string, string> = {};

  const settings = {
    leadMinutes: 20,
    slotMinutes: 30,
    daysAhead: 1,
    maxOrders: null as number | null,
    busy: null,
    hours: [
      { weekday: 2, opens: '11:00', closes: '14:00' },
      { weekday: 3, opens: '17:00', closes: '18:00' },
    ],
  };
  const settingsPath = (t: Tenant) => `/v1/locations/${t.location.id}/collection-settings`;
  const shop = (t: Tenant) => `/v1/storefront/${t.tenant.slug}`;
  const order = (over: Record<string, unknown> = {}) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' }, // Ofcom's reserved fictional range
    collectionAt: SLOT,
    lines: [
      { productId: ids.burger, optionIds: [ids.bacon], quantity: 2 },
      { productId: ids.wings, optionIds: [], quantity: 1 },
    ],
    expectedTotalPence: 2740, // (895 + 150) × 2 + 650
    paymentToken: 'test_approve',
    ...over,
  });
  const checkout = (body: object, t: Tenant = a) => request(app.getHttpServer()).post(`${shop(t)}/locations/main/orders`).send(body);
  const ordersWith = (idempotencyKey: string) =>
    prisma.order.findMany({
      where: { idempotencyKey },
      include: { lines: { orderBy: { id: 'asc' } }, payment: true, events: { orderBy: { id: 'asc' } } },
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    payments = app.get(PaymentProvider);
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'cafe', ['Cafe Burgers', 'Cafe Wings']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));

    const addProduct = async (t: Tenant, brandIndex: number, name: string, pricePence: number) => {
      const tenantId = t.tenant.id;
      const brandId = t.brands[brandIndex].id;
      const rate = await prisma.taxRate.upsert({
        where: { tenantId_name: { tenantId, name: 'Standard' } },
        update: {},
        create: { tenantId, name: 'Standard', rateBps: 2000 },
      });
      const category = await prisma.category.create({ data: { tenantId, brandId, name: `${name} category` } });
      return prisma.product.create({
        data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] },
      });
    };
    const burger = await addProduct(a, 0, 'Burger', 895);
    const wings = await addProduct(a, 1, 'Wings', 650);
    const rice = await addProduct(b, 0, 'Rice', 500);
    const tenantId = a.tenant.id;
    const extras = await prisma.modifierGroup.create({ data: { tenantId, brandId: a.brands[0].id, name: 'Extras', minSelect: 0, maxSelect: 1 } });
    const bacon = await prisma.modifier.create({ data: { tenantId, groupId: extras.id, name: 'Bacon', priceDeltaPence: 150 } });
    await prisma.productModifierGroup.create({ data: { tenantId, productId: burger.id, groupId: extras.id } });
    Object.assign(ids, { burger: burger.id, wings: wings.id, rice: rice.id, bacon: bacon.id });
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('opening hours', () => {
    const put = (token: string | null, t: Tenant, body: object) => {
      const req = request(app.getHttpServer()).put(settingsPath(t)).send(body);
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };

    it('no hours set: no collection times, and an order is refused', async () => {
      const slots = await request(app.getHttpServer()).get(`${shop(a)}/locations/main/collection-slots`).expect(200);
      expect(slots.body.data).toEqual({ timeZone: 'Europe/London', ordersOff: null, busyMinutes: null, days: [] });
      const res = await checkout(order()).expect(409);
      expect(res.body.error.code).toBe('slot_unavailable');
    });

    it('admins set them (audited); kitchen staff 403, signed out 401, other tenant 404', async () => {
      await put(null, a, settings).expect(401);
      await put(kitchen, a, settings).expect(403);
      await put(adminB, a, settings).expect(404);
      await request(app.getHttpServer()).get(settingsPath(a)).set('Authorization', `Bearer ${adminB}`).expect(404);
      expect(await prisma.openingHours.count({ where: { tenantId: a.tenant.id } })).toBe(0);

      const res = await put(admin, a, settings).expect(200);
      expect(res.body.data).toEqual(settings);
      const read = await request(app.getHttpServer()).get(settingsPath(a)).set('Authorization', `Bearer ${kitchen}`).expect(200);
      expect(read.body.data).toEqual(settings);
      expect(await prisma.auditEvent.count({ where: { tenantId: a.tenant.id, action: 'location.collection_set' } })).toBe(1);
      await put(adminB, b, settings).expect(200);
    });

    it('refuses impossible settings', async () => {
      for (const bad of [
        { ...settings, hours: [{ weekday: 1, opens: '14:00', closes: '11:00' }] },
        { ...settings, hours: [{ weekday: 1, opens: '25:00', closes: '26:00' }] },
        { ...settings, hours: [settings.hours[0], settings.hours[0]] },
        { ...settings, slotMinutes: 0 },
        { ...settings, daysAhead: 99 },
        { ...settings, maxOrders: 0 },
        { ...settings, maxOrders: undefined }, // leaving it out must not remove a limit
        { ...settings, busy: undefined },
        { ...settings, busy: { orders: 0, minutes: 5 } },
      ]) {
        expect((await put(admin, a, bad).expect(400)).body.error.code).toBe('validation_failed');
      }
    });

    it('lists the times customers can choose', async () => {
      const res = await request(app.getHttpServer()).get(`${shop(a)}/locations/main/collection-slots`).expect(200);
      expect(res.body.data.days).toEqual([
        { date: '2026-12-15', slots: ['2026-12-15T12:30:00.000Z', SLOT, '2026-12-15T13:30:00.000Z'] },
        { date: '2026-12-16', slots: ['2026-12-16T17:30:00.000Z'] },
      ]);
      await request(app.getHttpServer()).get(`${shop(a)}/locations/nowhere/collection-slots`).expect(404);
    });
  });

  describe('online orders switched off', () => {
    const path = (t: Tenant = a) => `/v1/locations/${t.location.id}/online-orders`;
    const put = (token: string | null, body: object, t: Tenant = a) => {
      const req = request(app.getHttpServer()).put(path(t)).send(body);
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };
    const get = async (url: string) => (await request(app.getHttpServer()).get(url).set('Authorization', `Bearer ${kitchen}`).expect(200)).body.data;
    const seen = async () => ({
      staff: (await get(path())).ordersOff,
      board: (await get(`/v1/locations/${a.location.id}/kitchen-board`)).location.ordersOff,
      shop: (await get(shop(a))).locations[0].ordersOff,
      times: (await get(`${shop(a)}/locations/main/collection-slots`)).ordersOff,
    });
    const everywhere = (off: object | null) => ({ staff: off, board: off, shop: off, times: off });
    afterEach(async () => {
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
      await put(admin, { on: true }).expect(200);
    });

    it('refuses new orders without charging, until someone switches them on; a checkout that had begun still finishes', async () => {
      const charge = vi.spyOn(payments, 'charge');
      const earlier = order();
      const { id } = (await checkout(earlier).expect(200)).body.data;
      charge.mockClear();
      expect((await put(kitchen, { on: false, minutes: null }).expect(200)).body.data).toEqual({ ordersOff: { until: null } });
      expect(await seen()).toEqual(everywhere({ until: null }));
      expect((await get(`${shop(a)}/locations/main/collection-slots`)).days).toEqual([]);

      const refused = order();
      expect((await checkout(refused).expect(409)).body.error.code).toBe('orders_off');
      expect(await ordersWith(refused.idempotencyKey)).toEqual([]);
      expect(charge).not.toHaveBeenCalled();
      expect((await checkout(earlier).expect(200)).body.data.id).toBe(id); // the same order, sent again
      await request(app.getHttpServer()).get(`${shop(a)}/locations/main/brands/${a.brands[0].slug}/menu`).expect(200); // the menu stays

      await put(kitchen, { on: true }).expect(200);
      expect(await seen()).toEqual(everywhere(null));
      await checkout(refused).expect(200);
      charge.mockRestore();
    });

    it('a pause ends by itself, and each change is in the log once', async () => {
      const count = () => prisma.auditEvent.count({ where: { tenantId: a.tenant.id, action: { in: ['location.orders_off', 'location.orders_on'] } } });
      const before = await count();
      const until = '2026-12-15T12:20:00.000Z';
      await put(kitchen, { on: false, minutes: 20 }).expect(200);
      await put(kitchen, { on: false, minutes: 20 }).expect(200); // a double tap
      expect(await count()).toBe(before + 1);
      expect(await seen()).toEqual(everywhere({ until }));
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(until));
      expect(await seen()).toEqual(everywhere(null));
      await checkout(order()).expect(200);
    });

    it('is for admins and the kitchen’s own staff only', async () => {
      const driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
      const elsewhere = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', []));
      const off = { on: false, minutes: 20 };
      await put(null, off).expect(401);
      await put(driver, off).expect(403);
      await put(elsewhere, off).expect(404);
      await put(adminB, off).expect(404);
      for (const body of [{}, { on: false }, { on: false, minutes: 1 }, { on: false, minutes: 9999 }, { on: true, minutes: 20 }]) await put(kitchen, body).expect(400);
      for (const token of [elsewhere, adminB]) await request(app.getHttpServer()).get(path()).set('Authorization', `Bearer ${token}`).expect(404);
      expect(await seen()).toEqual(everywhere(null));
    });
  });

  describe('checkout', () => {
    let charge: MockInstance<PaymentProvider['charge']>;
    beforeEach(() => {
      charge = vi.spyOn(payments, 'charge');
    });
    afterEach(() => {
      charge.mockRestore();
    });

    it('AC-01/AC-02: stores a placed order with lines per brand, totals, payment and history', async () => {
      const body = order();
      const res = await checkout(body).expect(200);
      expect(res.body.data).toMatchObject({
        status: 'placed',
        collectionAt: SLOT,
        totalPence: 2740,
        vatPence: 456, // 348 + 108
        lines: [
          { name: 'Burger', brandName: 'Cafe Burgers', options: ['Bacon'], quantity: 2, lineTotalPence: 2090 },
          { name: 'Wings', brandName: 'Cafe Wings', options: [], quantity: 1, lineTotalPence: 650 },
        ],
      });
      const [stored, ...rest] = await ordersWith(body.idempotencyKey);
      expect(rest).toEqual([]);
      expect(stored).toMatchObject({ tenantId: a.tenant.id, status: 'placed', customerPhone: '07700900123', totalPence: 2740 });
      expect(stored.lines.map((l) => [l.brandId, l.unitPricePence, l.vatRateBps])).toEqual([
        [a.brands[0].id, 1045, 2000],
        [a.brands[1].id, 650, 2000],
      ]);
      expect(stored.payment).toMatchObject({ provider: 'simulated', status: 'succeeded', amountPence: 2740 });
      expect(stored.events.map((e) => [e.fromStatus, e.toStatus])).toEqual([
        [null, 'pending_payment'],
        ['pending_payment', 'placed'],
      ]);
    });

    it('the order page shows no personal details, and AC-07: not through another shop', async () => {
      const { id } = (await checkout(order()).expect(200)).body.data;
      const res = await request(app.getHttpServer()).get(`${shop(a)}/orders/${id}`).expect(200);
      expect(JSON.stringify(res.body)).not.toMatch(/Test Customer|07700|tenantId|idempotency|simulated/);
      await request(app.getHttpServer()).get(`${shop(b)}/orders/${id}`).expect(404);
      await request(app.getHttpServer()).get(`${shop(a)}/orders/${randomUUID()}`).expect(404);
    });

    it('AC-03: a declined payment places no order, and paying again works with a new key', async () => {
      const declined = order({ paymentToken: 'test_decline' });
      const res = await checkout(declined).expect(402);
      expect(res.body.error.code).toBe('payment_failed');
      const [stored] = await ordersWith(declined.idempotencyKey);
      expect(stored).toMatchObject({ status: 'cancelled', payment: { status: 'failed' } });
      // The same key stays declined, even with an approving token: one key, one outcome.
      await checkout({ ...declined, paymentToken: 'test_approve' }).expect(402);
      await checkout(order()).expect(200);
    });

    it('AC-04: the same checkout sent twice gives the same order and one charge', async () => {
      const body = order();
      const first = await checkout(body).expect(200);
      const second = await checkout(body).expect(200);
      expect(second.body).toEqual(first.body);
      expect(await ordersWith(body.idempotencyKey)).toHaveLength(1);
      expect(charge).toHaveBeenCalledTimes(1);
    });

    it('AC-04: ten identical requests at once give one order and one payment', async () => {
      const body = order();
      const responses = await Promise.all(Array.from({ length: 10 }, () => checkout(body)));
      expect(responses.map((r) => r.status)).toEqual(Array(10).fill(200));
      expect(new Set(responses.map((r) => r.body.data.id)).size).toBe(1);
      const stored = await ordersWith(body.idempotencyKey);
      expect(stored).toHaveLength(1);
      expect(stored[0].events).toHaveLength(2);
      // Every call to the provider carried the same key, so it can charge only once.
      expect(new Set(charge.mock.calls.map(([c]) => c.idempotencyKey))).toEqual(new Set([stored[0].id]));
    });

    it('AC-04: if the payment service fails halfway, a retry finishes the same order', async () => {
      charge.mockRejectedValueOnce(new Error('timeout'));
      const body = order();
      const res = await checkout(body).expect(502);
      expect(res.body.error.code).toBe('payment_unavailable');
      expect((await ordersWith(body.idempotencyKey))[0].status).toBe('pending_payment');
      // Different details with the same key are not mixed into the unfinished order.
      await checkout({ ...body, customer: { name: 'Someone Else', phone: '07700900124' } }).expect(409);

      await checkout(body).expect(200);
      const [stored, ...rest] = await ordersWith(body.idempotencyKey);
      expect(rest).toEqual([]);
      expect(stored.status).toBe('placed');
      expect(charge.mock.calls[0][0].idempotencyKey).toBe(charge.mock.calls[1][0].idempotencyKey);
    });

    it('AC-04: a key already used for a different order points to that order instead of returning it', async () => {
      const body = order();
      const { id } = (await checkout(body).expect(200)).body.data;
      const res = await checkout({ ...body, collectionAt: '2026-12-15T13:30:00.000Z' }).expect(409);
      expect(res.body.error).toMatchObject({ code: 'already_ordered', details: [{ path: 'orderId', message: id }] });
      expect(await ordersWith(body.idempotencyKey)).toHaveLength(1);
    });

    it('AC-05: sold out since the basket was shown → nothing stored or charged', async () => {
      const body = order();
      await prisma.product.update({ where: { id: ids.wings }, data: { isAvailable: false } });
      const res = await checkout(body).expect(409);
      await prisma.product.update({ where: { id: ids.wings }, data: { isAvailable: true } });
      expect(res.body.error.code).toBe('basket_changed');
      expect(await ordersWith(body.idempotencyKey)).toEqual([]);
      expect(charge).not.toHaveBeenCalled();
    });

    it('never charges a total the customer did not see', async () => {
      const res = await checkout(order({ expectedTotalPence: 1 })).expect(409);
      expect(res.body.error.code).toBe('basket_changed');
    });

    it('AC-08: a later price and name change leaves the order as it was', async () => {
      const { id } = (await checkout(order()).expect(200)).body.data;
      await prisma.product.update({ where: { id: ids.burger }, data: { pricePence: 1500, name: 'Renamed' } });
      const res = await request(app.getHttpServer()).get(`${shop(a)}/orders/${id}`).expect(200);
      await prisma.product.update({ where: { id: ids.burger }, data: { pricePence: 895, name: 'Burger' } });
      expect(res.body.data).toMatchObject({ totalPence: 2740, lines: [{ name: 'Burger', lineTotalPence: 2090 }, { name: 'Wings' }] });
    });

    it('refuses times that are not offered', async () => {
      for (const collectionAt of ['2026-12-15T12:00:00.000Z', '2026-12-15T13:07:00.000Z', '2026-12-20T13:00:00.000Z']) {
        expect((await checkout(order({ collectionAt })).expect(409)).body.error.code).toBe('slot_unavailable');
      }
    });

    describe('special days', () => {
      const DATE = '2026-12-16';
      const AT = '2026-12-16T17:30:00.000Z';
      const path = (t: Tenant, date = '') => `/v1/locations/${t.location.id}/special-days${date && `/${date}`}`;
      const send = (method: 'get' | 'put' | 'delete', token: string | null, url: string, body?: object) => {
        const req = request(app.getHttpServer())[method](url);
        if (token) req.set('Authorization', `Bearer ${token}`);
        return body ? req.send(body) : req;
      };
      const closed = { hours: null };
      const days = async (t: Tenant = a): Promise<string[]> => {
        const res = await request(app.getHttpServer()).get(`${shop(t)}/locations/main/collection-slots`).expect(200);
        return res.body.data.days.map((d: { date: string }) => d.date);
      };

      afterEach(async () => {
        await prisma.specialDay.deleteMany({ where: { tenantId: a.tenant.id } });
        const where = { tenantId: a.tenant.id, collectionAt: new Date(AT) };
        await prisma.payment.deleteMany({ where: { order: where } });
        await prisma.order.deleteMany({ where });
      });

      it('closing a date hides it, refuses orders without charging, and removing it opens it again', async () => {
        const res = await send('put', admin, path(a, DATE), closed).expect(200);
        expect(res.body.data).toEqual([{ date: DATE, hours: null, affectedOrders: 0 }]);
        expect(await days()).toEqual(['2026-12-15']);
        const refused = await checkout(order({ collectionAt: AT })).expect(409);
        expect(refused.body.error.code).toBe('slot_unavailable');
        expect(charge).not.toHaveBeenCalled();

        expect((await send('delete', admin, path(a, DATE)).expect(200)).body.data).toEqual([]);
        expect(await days()).toEqual(['2026-12-15', DATE]);
        await send('delete', admin, path(a, DATE)).expect(404);
        const actions = await prisma.auditEvent.findMany({
          where: { tenantId: a.tenant.id, action: { startsWith: 'location.special_day' } },
          orderBy: { id: 'asc' },
        });
        expect(actions.map((e) => [e.action, e.changes])).toEqual([
          ['location.special_day_set', { date: DATE, hours: null }],
          ['location.special_day_removed', { date: DATE }],
        ]);
      });

      it('different hours: customers get those times; setting the date again replaces it', async () => {
        await send('put', admin, path(a, DATE), closed).expect(200);
        const hours = { opens: '09:00', closes: '10:00' };
        expect((await send('put', admin, path(a, DATE), { hours }).expect(200)).body.data).toEqual([{ date: DATE, hours, affectedOrders: 0 }]);
        const res = await request(app.getHttpServer()).get(`${shop(a)}/locations/main/collection-slots`).expect(200);
        expect(res.body.data.days[1]).toEqual({ date: DATE, slots: ['2026-12-16T09:30:00.000Z'] });
      });

      it('counts the orders already taken outside the new hours, and keeps them', async () => {
        const { id } = (await checkout(order({ collectionAt: AT })).expect(200)).body.data;
        const affected = async (body: object) => (await send('put', admin, path(a, DATE), body).expect(200)).body.data[0].affectedOrders;
        expect(await affected(closed)).toBe(1);
        expect(await affected({ hours: { opens: '09:00', closes: '12:00' } })).toBe(1);
        expect(await affected({ hours: { opens: '17:00', closes: '20:00' } })).toBe(0);
        expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe('placed');
      });

      it('AC-07: any role reads; only admins change; never another tenant', async () => {
        await send('put', null, path(a, DATE), closed).expect(401);
        await send('put', kitchen, path(a, DATE), closed).expect(403);
        await send('put', adminB, path(a, DATE), closed).expect(404);
        expect(await prisma.specialDay.count({ where: { tenantId: a.tenant.id } })).toBe(0);

        await send('put', admin, path(a, DATE), closed).expect(200);
        await send('delete', null, path(a, DATE)).expect(401);
        await send('delete', kitchen, path(a, DATE)).expect(403);
        await send('delete', adminB, path(a, DATE)).expect(404);
        await send('get', null, path(a)).expect(401);
        await send('get', adminB, path(a)).expect(404);
        expect((await send('get', kitchen, path(a)).expect(200)).body.data).toHaveLength(1);
        expect(await days(b)).toContain(DATE);
      });

      it('refuses past and impossible dates and hours', async () => {
        const cases: [string, object, string][] = [
          ['2026-12-14', closed, 'date'],
          ['2062-12-25', closed, 'date'],
          ['2026-02-30', closed, ''], // from the address, so no field name
          [DATE, { hours: { opens: '14:00', closes: '11:00' } }, 'hours.closes'],
          [DATE, {}, 'hours'], // leaving it out must not close the kitchen
        ];
        for (const [date, body, field] of cases) {
          const res = await send('put', admin, path(a, date), body).expect(400);
          expect(res.body.error.details[0].path, `${date} ${field}`).toBe(field);
        }
      });
    });

    describe('orders per collection time', () => {
      const FULL = '2026-12-16T17:30:00.000Z'; // nothing else here uses this time
      const limit = (t: Tenant, maxOrders: number | null) =>
        prisma.location.update({ where: { id: t.location.id }, data: { collectionMaxOrders: maxOrders } });
      const offered = async (t: Tenant = a): Promise<string[]> => {
        const res = await request(app.getHttpServer()).get(`${shop(t)}/locations/main/collection-slots`).expect(200);
        return res.body.data.days.flatMap((d: { slots: string[] }) => d.slots);
      };
      const code = (res: { status: number; body: { error?: { code: string } } }) => res.body.error?.code ?? res.status;

      beforeEach(() => limit(a, 2));
      afterEach(async () => {
        await limit(a, null);
        const where = { tenantId: a.tenant.id, collectionAt: new Date(FULL) };
        await prisma.payment.deleteMany({ where: { order: where } });
        await prisma.order.deleteMany({ where });
      });

      it('hides a time once it is full and refuses it, without charging', async () => {
        await checkout(order({ collectionAt: FULL })).expect(200);
        expect(await offered()).toContain(FULL);
        await checkout(order({ collectionAt: FULL })).expect(200);
        expect(await offered()).not.toContain(FULL);
        charge.mockClear();
        const late = order({ collectionAt: FULL });
        expect(code(await checkout(late).expect(409))).toBe('slot_unavailable');
        expect(charge).not.toHaveBeenCalled();
        expect(await ordersWith(late.idempotencyKey)).toEqual([]);
      });

      it('eight customers at once for two places: exactly two get in', async () => {
        const results = await Promise.all(Array.from({ length: 8 }, () => checkout(order({ collectionAt: FULL }))));
        expect(results.filter((r) => code(r) === 200)).toHaveLength(2);
        expect(results.filter((r) => code(r) === 'slot_unavailable')).toHaveLength(6);
        expect(await prisma.order.count({ where: { tenantId: a.tenant.id, collectionAt: new Date(FULL), status: 'placed' } })).toBe(2);
      });

      it('AC-04: the same checkout sent many times for the last place is one order, never "full"', async () => {
        await limit(a, 1);
        const body = order({ collectionAt: FULL });
        const results = await Promise.all(Array.from({ length: 6 }, () => checkout(body)));
        expect(results.map(code)).toEqual(Array(6).fill(200));
        expect(await ordersWith(body.idempotencyKey)).toHaveLength(1);
        await checkout(body).expect(200); // and again later, when the time is full
      });

      it('a declined payment gives its place back', async () => {
        await limit(a, 1);
        await checkout(order({ collectionAt: FULL, paymentToken: 'test_decline' })).expect(402);
        await checkout(order({ collectionAt: FULL })).expect(200);
      });

      it('an unfinished payment keeps its place for a while, not for ever', async () => {
        await limit(a, 1);
        charge.mockRejectedValueOnce(new Error('timeout'));
        const stuck = order({ collectionAt: FULL });
        await checkout(stuck).expect(502);
        expect(await offered()).not.toContain(FULL);
        const createdAt = new Date(NOW.getTime() - (PENDING_HOLD_MINUTES + 1) * 60_000);
        await prisma.order.updateMany({ where: { idempotencyKey: stuck.idempotencyKey }, data: { createdAt } });
        expect(await offered()).toContain(FULL);
        await checkout(order({ collectionAt: FULL })).expect(200);
      });

      it("AC-07: one shop's orders never fill another's times", async () => {
        await limit(a, 1);
        await limit(b, 1);
        await checkout(order({ collectionAt: FULL })).expect(200);
        expect(await offered(a)).not.toContain(FULL);
        expect(await offered(b)).toContain(FULL);
        await limit(b, null);
      });
    });

    it("AC-07: can't order another tenant's dish; the same key is separate per tenant", async () => {
      const lines = [{ productId: ids.rice, optionIds: [], quantity: 1 }];
      const body = order({ lines, expectedTotalPence: 500 });
      expect((await checkout(body).expect(409)).body.error.code).toBe('basket_changed');
      await checkout(body, b).expect(200);
      const mine = order({ idempotencyKey: body.idempotencyKey });
      await checkout(mine).expect(200);
      expect((await ordersWith(body.idempotencyKey)).map((o) => o.tenantId).sort()).toEqual([a.tenant.id, b.tenant.id].sort());
    });

    it('400 for bad details, naming the field', async () => {
      const cases: [Record<string, unknown>, string][] = [
        [{ customer: { name: ' ', phone: '07700900123' } }, 'customer.name'],
        [{ customer: { name: 'A', phone: '12345' } }, 'customer.phone'],
        [{ collectionAt: 'soon' }, 'collectionAt'],
        [{ paymentToken: '4242424242424242' }, 'paymentToken'],
      ];
      for (const [over, path] of cases) {
        const res = await checkout(order(over)).expect(400);
        expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain(path);
      }
      expect((await checkout(order({ lines: [], expectedTotalPence: 0 })).expect(409)).body.error.code).toBe('basket_changed');
    });
  });
});
