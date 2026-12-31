import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('stations, order management and kitchen display (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;
  const ids: Record<string, string> = {};

  const as = (token: string | null) => {
    const call = (method: 'get' | 'post' | 'put' | 'patch', path: string, body?: object) => {
      const req = request(app.getHttpServer())[method](path);
      if (token) req.set('Authorization', `Bearer ${token}`);
      return body ? req.send(body) : req;
    };
    return {
      get: (path: string) => call('get', path),
      post: (path: string, body?: object) => call('post', path, body),
      put: (path: string, body: object) => call('put', path, body),
      patch: (path: string, body: object) => call('patch', path, body),
    };
  };
  const at = (t: Tenant, rest: string) => `/v1/locations/${t.location.id}/${rest}`;
  const board = async () => (await as(kitchen).get(at(a, 'kitchen-board')).expect(200)).body.data;

  /** Places a paid order through the real checkout: burger (grill), wings (fryer), water (no station). */
  async function placeOrder(products = ['burger', 'wings'], collectionAt = '2026-12-15T13:00:00.000Z', paymentToken = 'test_approve', more: object = {}) {
    const prices: Record<string, number> = { burger: 895, wings: 650, water: 120 };
    const res = await request(app.getHttpServer())
      .post(`/v1/storefront/${a.tenant.slug}/locations/main/orders`)
      .send({
        idempotencyKey: randomUUID(),
        customer: { name: 'Test Customer', phone: '07700 900123' },
        collectionAt,
        lines: products.map((p) => ({ productId: ids[p], optionIds: [], quantity: 1 })),
        expectedTotalPence: products.reduce((sum, p) => sum + prices[p], 0),
        paymentToken,
        ...more,
      });
    if (paymentToken === 'test_approve' && res.status !== 200) throw new Error(JSON.stringify(res.body));
    const order = await prisma.order.findFirstOrThrow({
      where: { tenantId: a.tenant.id },
      orderBy: { id: 'desc' },
      include: { lines: { include: { product: true } } },
    });
    const line = (p: string) => order.lines.find((l) => l.productId === ids[p])!.id;
    return { id: order.id, line, path: (step: string) => `/v1/orders/${order.id}/${step}` };
  }
  const statusOf = async (id: string) => (await prisma.order.findUniqueOrThrow({ where: { id } })).status;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T12:00:00Z'));
    a = await createTenant(prisma, 'kds', ['Kds Burgers', 'Kds Wings']);
    b = await createTenant(prisma, 'kdsother', ['Kds Other']);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const tenantId = a.tenant.id;
    await prisma.openingHours.create({ data: { tenantId, locationId: a.location.id, weekday: 2, opensMinute: 660, closesMinute: 1320 } });
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    for (const [key, brandIndex, pricePence] of [['burger', 0, 895], ['wings', 1, 650], ['water', 1, 120]] as const) {
      const brandId = a.brands[brandIndex].id;
      const category = await prisma.category.create({ data: { tenantId, brandId, name: `${key} category` } });
      const product = await prisma.product.create({
        data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: key, pricePence, allergens: [] },
      });
      ids[key] = product.id;
      ids[`${key}Category`] = category.id;
    }
    const other = await prisma.category.create({ data: { tenantId: b.tenant.id, brandId: b.brands[0].id, name: 'Other' } });
    ids.otherCategory = other.id;
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('stations', () => {
    it('admins add them; kitchen staff 403, signed out 401, another tenant 404, duplicates 409', async () => {
      await as(null).post(at(a, 'stations'), { name: 'Grill' }).expect(401);
      await as(kitchen).post(at(a, 'stations'), { name: 'Grill' }).expect(403);
      await as(adminB).post(at(a, 'stations'), { name: 'Grill' }).expect(404);
      ids.grill = (await as(admin).post(at(a, 'stations'), { name: 'Grill' }).expect(201)).body.data.id;
      ids.fryer = (await as(admin).post(at(a, 'stations'), { name: 'Fryer' }).expect(201)).body.data.id;
      ids.otherStation = (await as(adminB).post(at(b, 'stations'), { name: 'Grill' }).expect(201)).body.data.id;
      expect((await as(admin).post(at(a, 'stations'), { name: 'Grill' }).expect(409)).body.error.code).toBe('conflict');
      await as(admin).post(at(a, 'stations'), { name: ' ' }).expect(400);
    });

    it('admins route categories to them; kitchen 403, nothing of another tenant is accepted', async () => {
      const routes = [
        { categoryId: ids.burgerCategory, stationId: ids.grill },
        { categoryId: ids.wingsCategory, stationId: ids.fryer },
      ];
      const path = at(a, 'station-routes');
      await as(kitchen).put(path, { routes }).expect(403);
      await as(adminB).put(path, { routes }).expect(404);
      await as(admin).put(path, { routes: [{ categoryId: ids.burgerCategory, stationId: ids.otherStation }] }).expect(404);
      await as(admin).put(path, { routes: [{ categoryId: ids.otherCategory, stationId: ids.grill }] }).expect(404);
      await as(admin).put(path, { routes: [routes[0], routes[0]] }).expect(400);
      await as(admin).put(path, { routes }).expect(200);

      const setup = (await as(kitchen).get(at(a, 'stations')).expect(200)).body.data;
      expect(setup.stations.map((s: { name: string }) => s.name)).toEqual(['Fryer', 'Grill']);
      const byCategory = Object.fromEntries(setup.categories.map((c: { id: string; stationId: string | null }) => [c.id, c.stationId]));
      expect(byCategory).toEqual({ [ids.burgerCategory]: ids.grill, [ids.wingsCategory]: ids.fryer, [ids.waterCategory]: null });
      await as(adminB).get(at(a, 'stations')).expect(404);
      const audited = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, action: { in: ['station.created', 'location.station_routes_set'] } } });
      expect(audited).toHaveLength(3);
    });

    it('the database refuses sending a category to another kitchen’s station', async () => {
      await expect(
        prisma.categoryStation.create({
          data: { tenantId: a.tenant.id, categoryId: ids.waterCategory, locationId: a.location.id, stationId: ids.otherStation },
        }),
      ).rejects.toThrow();
    });
  });

  describe('kitchen', () => {
    it('AC-02, AC-06: a paid order shows at once, each dish at its station; nothing personal on the board', async () => {
      const order = await placeOrder(['burger', 'wings', 'water']);
      const data = await board();
      const shown = data.orders.find((o: { id: string }) => o.id === order.id);
      expect(shown).toMatchObject({ status: 'placed', reference: order.id.slice(-6).toUpperCase(), collectionAt: '2026-12-15T13:00:00.000Z' });
      const stations = Object.fromEntries(shown.lines.map((l: { name: string; stationId: string | null }) => [l.name, l.stationId]));
      expect(stations).toEqual({ burger: ids.grill, wings: ids.fryer, water: null });
      expect(data.now).toBe('2026-12-15T12:00:00.000Z');
      expect(JSON.stringify(data)).not.toMatch(/Test Customer|07700/);
    });

    it('a declined order never reaches the kitchen', async () => {
      const order = await placeOrder(['burger'], undefined, 'test_decline');
      expect(await statusOf(order.id)).toBe('cancelled');
      expect((await board()).orders.some((o: { id: string }) => o.id === order.id)).toBe(false);
      await as(kitchen).post(order.path('accept')).expect(409);
    });

    it('kitchen staff take an order from placed to completed, with who did it', async () => {
      const order = await placeOrder();
      await as(kitchen).post(order.path('prep'), { lineIds: [order.line('burger')], to: 'preparing' }).expect(409); // accept first
      await as(kitchen).post(order.path('accept')).expect(200);
      await as(kitchen).post(order.path('complete')).expect(409); // not ready
      const steps: [string, 'preparing' | 'ready', string][] = [
        ['burger', 'preparing', 'preparing'],
        ['burger', 'ready', 'preparing'], // the wings aren't done
        ['wings', 'ready', 'ready'],
      ];
      for (const [dish, to, status] of steps) {
        const res = await as(kitchen).post(order.path('prep'), { lineIds: [order.line(dish)], to }).expect(200);
        expect(res.body.data.status).toBe(status);
      }
      await as(kitchen).post(order.path('complete')).expect(200);
      expect((await board()).orders.some((o: { id: string }) => o.id === order.id)).toBe(false);

      const detail = (await as(kitchen).get(`/v1/orders/${order.id}`).expect(200)).body.data;
      expect(detail.history.map((h: { status: string; by: string | null }) => [h.status, h.by])).toEqual([
        ['pending_payment', null],
        ['placed', null],
        ['accepted', 'Test kitchen'],
        ['preparing', 'Test kitchen'],
        ['ready', 'Test kitchen'],
        ['completed', 'Test kitchen'],
      ]);
      expect(detail).toMatchObject({ customerPhone: expect.any(String), paymentStatus: 'succeeded', totalPence: 1545 });
      expect(await prisma.auditEvent.count({ where: { entityId: order.id } })).toBe(5);
    });

    it('repeating a step changes nothing: double taps and two screens are safe', async () => {
      const order = await placeOrder(['burger']);
      const accepts = await Promise.all(Array.from({ length: 5 }, () => as(kitchen).post(order.path('accept'))));
      expect(accepts.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      const ready = { lineIds: [order.line('burger')], to: 'ready' };
      await as(kitchen).post(order.path('prep'), ready).expect(200);
      await as(kitchen).post(order.path('prep'), { ...ready, to: 'preparing' }).expect(200); // late tap never goes back
      expect(await statusOf(order.id)).toBe('ready');
      expect(await prisma.orderStatusEvent.count({ where: { orderId: order.id } })).toBe(4);
    });

    it('two stations finishing at the same moment always make the order ready', async () => {
      for (let i = 0; i < 8; i++) {
        const order = await placeOrder();
        await as(kitchen).post(order.path('accept')).expect(200);
        await Promise.all(['burger', 'wings'].map((d) => as(kitchen).post(order.path('prep'), { lineIds: [order.line(d)], to: 'ready' }).expect(200)));
        expect(await statusOf(order.id)).toBe('ready');
      }
    }, 20_000); // eight whole orders: about 4 s on a quiet machine

    it('switching a station off never hides its dishes', async () => {
      const order = await placeOrder(['burger']);
      await as(kitchen).patch(`/v1/stations/${ids.grill}`, { isActive: false }).expect(403);
      await as(adminB).patch(`/v1/stations/${ids.grill}`, { isActive: false }).expect(404);
      await as(admin).patch(`/v1/stations/${ids.grill}`, { isActive: false }).expect(200);
      const later = await placeOrder(['burger']);
      const data = await board();
      expect(data.stations.map((s: { name: string }) => s.name)).toEqual(['Fryer']);
      for (const { id } of [order, later]) {
        expect(data.orders.find((o: { id: string }) => o.id === id).lines[0].stationId).toBeNull();
      }
      await as(admin).patch(`/v1/stations/${ids.grill}`, { isActive: true }).expect(200);
    });

    describe('undo', () => {
      const prep = (to: string, ...lineIds: string[]) => ({ lineIds, to });
      const back = (from: string, ...lines: { id: string; to: string }[]) => ({ step: 'prep', from, lines });
      const undo = (order: { path: (s: string) => string }, body: object, status = 200) =>
        as(kitchen).post(order.path('undo'), body).expect(status);

      it('takes back each kind of tap, and the history says so', async () => {
        const order = await placeOrder();
        const [burger, wings] = [order.line('burger'), order.line('wings')];
        await as(kitchen).post(order.path('accept')).expect(200);
        expect((await undo(order, { step: 'accept' })).body.data.status).toBe('placed');
        await as(kitchen).post(order.path('accept')).expect(200);

        await as(kitchen).post(order.path('prep'), prep('preparing', burger)).expect(200);
        expect((await undo(order, back('preparing', { id: burger, to: 'waiting' }))).body.data.status).toBe('accepted');

        // One tap made both ready from different states: each goes back to its own.
        await as(kitchen).post(order.path('prep'), prep('preparing', burger)).expect(200);
        await as(kitchen).post(order.path('prep'), prep('ready', burger, wings)).expect(200);
        const res = await undo(order, back('ready', { id: burger, to: 'preparing' }, { id: wings, to: 'waiting' }));
        expect(res.body.data.status).toBe('preparing');
        expect(Object.fromEntries(res.body.data.lines.map((l: { name: string; prepStatus: string }) => [l.name, l.prepStatus]))).toEqual({
          burger: 'preparing',
          wings: 'waiting',
        });

        await as(kitchen).post(order.path('prep'), prep('ready', burger, wings)).expect(200);
        await as(kitchen).post(order.path('complete')).expect(200);
        expect((await undo(order, { step: 'complete' })).body.data.status).toBe('ready');
        expect((await board()).orders.some((o: { id: string }) => o.id === order.id)).toBe(true);

        const { history } = (await as(kitchen).get(`/v1/orders/${order.id}`).expect(200)).body.data;
        expect(history.filter((h: { undone: boolean }) => h.undone).map((h: { status: string; by: string }) => [h.status, h.by])).toEqual([
          ['placed', 'Test kitchen'],
          ['accepted', 'Test kitchen'],
          ['preparing', 'Test kitchen'],
          ['ready', 'Test kitchen'],
        ]);
        expect(await prisma.auditEvent.count({ where: { entityId: order.id, action: { startsWith: 'order.undo_' } } })).toBe(4);
      });

      it('pressed several times at once, it takes back one step only', async () => {
        const order = await placeOrder(['burger']);
        const id = order.line('burger');
        await as(kitchen).post(order.path('accept')).expect(200);
        await as(kitchen).post(order.path('prep'), prep('preparing', id)).expect(200);
        await as(kitchen).post(order.path('prep'), prep('ready', id)).expect(200);
        await Promise.all(Array.from({ length: 5 }, () => undo(order, back('ready', { id, to: 'preparing' }))));
        expect(await statusOf(order.id)).toBe('preparing');
        expect(await prisma.auditEvent.count({ where: { entityId: order.id, action: 'order.undo_prep' } })).toBe(1);
      });

      it("never takes back another station's work, or a step the order has passed", async () => {
        const order = await placeOrder();
        const [burger, wings] = [order.line('burger'), order.line('wings')];
        await as(kitchen).post(order.path('accept')).expect(200);
        await as(kitchen).post(order.path('prep'), prep('preparing', burger)).expect(200);
        await undo(order, { step: 'accept' }, 409); // cooking has started
        await as(kitchen).post(order.path('prep'), prep('ready', burger)).expect(200);
        await undo(order, back('preparing', { id: burger, to: 'waiting' }), 409); // it is ready by now
        await as(kitchen).post(order.path('prep'), prep('ready', wings)).expect(200);
        await undo(order, back('ready', { id: wings, to: 'waiting' }));
        const { lines } = (await as(kitchen).get(`/v1/orders/${order.id}`).expect(200)).body.data;
        expect(lines.find((l: { id: string }) => l.id === burger).prepStatus).toBe('ready');

        await as(kitchen).post(order.path('prep'), prep('ready', wings)).expect(200);
        await as(kitchen).post(order.path('complete')).expect(200);
        await undo(order, back('ready', { id: wings, to: 'waiting' }), 409); // handed over
        expect(await statusOf(order.id)).toBe('completed');
      });

      it('an order handed over long ago stays handed over', async () => {
        const order = await placeOrder(['burger']);
        await as(kitchen).post(order.path('accept')).expect(200);
        await as(kitchen).post(order.path('prep'), prep('ready', order.line('burger'))).expect(200);
        await as(kitchen).post(order.path('complete')).expect(200);
        const collected = (createdAt: string) =>
          prisma.orderStatusEvent.updateMany({ where: { orderId: order.id, toStatus: 'completed' }, data: { createdAt: new Date(createdAt) } });
        await collected('2026-12-15T11:44:00Z'); // 16 minutes before the test's "now"
        await undo(order, { step: 'complete' }, 409);
        await collected('2026-12-15T11:46:00Z');
        await undo(order, { step: 'complete' });
      });

      it('refuses bad input, other orders’ dishes, other tenants and signed-out callers', async () => {
        const order = await placeOrder(['burger']);
        const other = await placeOrder(['wings']);
        const id = order.line('burger');
        await as(kitchen).post(order.path('accept')).expect(200);
        for (const body of [
          {},
          { step: 'place' },
          back('ready'),
          back('preparing', { id, to: 'preparing' }),
          back('ready', { id, to: 'ready' }),
          back('ready', { id, to: 'waiting' }, { id, to: 'preparing' }),
        ]) {
          await undo(order, body, 400);
        }
        await undo(order, back('ready', { id: other.line('wings'), to: 'waiting' }), 404);
        await as(adminB).post(order.path('undo'), { step: 'accept' }).expect(404);
        await as(null).post(order.path('undo'), { step: 'accept' }).expect(401);
        expect(await statusOf(order.id)).toBe('accepted');
        // A declined order was never in the kitchen.
        await undo(await placeOrder(['burger'], undefined, 'test_decline'), { step: 'accept' }, 409);
      });
    });

    it('refuses bad input and dishes of another order', async () => {
      const order = await placeOrder(['burger']);
      const other = await placeOrder(['wings']);
      await as(kitchen).post(order.path('accept')).expect(200);
      await as(kitchen).post(order.path('prep'), { lineIds: [other.line('wings')], to: 'ready' }).expect(404);
      await as(kitchen).post(order.path('prep'), { lineIds: [], to: 'ready' }).expect(400);
      await as(kitchen).post(order.path('prep'), { lineIds: [order.line('burger')], to: 'waiting' }).expect(400);
    });
  });

  describe('accepting automatically', () => {
    const path = () => at(a, 'auto-accept');
    const turn = async (on: boolean, token = kitchen) => expect((await as(token).put(path(), { on }).expect(200)).body.data).toEqual({ autoAccept: on });
    afterEach(() => prisma.location.updateMany({ where: { tenantId: a.tenant.id }, data: { autoAccept: false } }));

    it('is off at first; the kitchen and admins may switch it, and the log says who did', async () => {
      expect((await board()).location.autoAccept).toBe(false);
      await turn(true);
      await turn(true); // twice is fine, and one line in the log
      expect((await board()).location.autoAccept).toBe(true);
      expect((await as(admin).get(`/v1/locations/${a.location.id}`).expect(200)).body.data.autoAccept).toBe(true);
      await turn(false, admin);
      const log = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, action: { startsWith: 'location.auto_accept' } }, orderBy: { id: 'asc' }, select: { action: true, entityId: true } });
      expect(log).toEqual(['on', 'off'].map((s) => ({ action: `location.auto_accept_${s}`, entityId: a.location.id })));
    });

    it('refuses drivers, staff of another kitchen, other tenants, signed-out callers and bad input', async () => {
      const { tenant, location } = a;
      const driver = await signIn(app, await createStaff(prisma, tenant.id, 'driver'));
      const elsewhere = await signIn(app, await createStaff(prisma, tenant.id, 'kitchen', []));
      await as(null).put(path(), { on: true }).expect(401);
      await as(driver).put(path(), { on: true }).expect(403);
      await as(elsewhere).put(path(), { on: true }).expect(404);
      await as(adminB).put(path(), { on: true }).expect(404);
      await as(kitchen).put(path(), {}).expect(400);
      await as(kitchen).put(path(), { on: 'yes' }).expect(400);
      expect((await prisma.location.findUniqueOrThrow({ where: { id: location.id } })).autoAccept).toBe(false);
    });

    it('on: a paid order is accepted at once and can be cooked; off again: the next one waits', async () => {
      const waiting = await placeOrder(['burger']);
      await turn(true);
      const order = await placeOrder(['burger']);
      expect(await statusOf(order.id)).toBe('accepted');
      const { history } = (await as(kitchen).get(`/v1/orders/${order.id}`).expect(200)).body.data;
      expect(history.map((h: { status: string; by: string | null }) => [h.status, h.by])).toEqual([['pending_payment', null], ['placed', null], ['accepted', null]]);
      await as(kitchen).post(order.path('accept')).expect(200); // a tap that comes too late changes nothing
      await as(kitchen).post(order.path('prep'), { lineIds: [order.line('burger')], to: 'ready' }).expect(200);
      expect(await statusOf(waiting.id)).toBe('placed'); // it was there before the switch
      await turn(false);
      expect(await statusOf((await placeOrder(['burger'])).id)).toBe('placed');
    });

    it('an order with an allergy still waits for a person, and a declined one is never accepted', async () => {
      await turn(true);
      const order = await placeOrder(['burger'], undefined, undefined, { allergies: 'peanuts' });
      expect(await statusOf(order.id)).toBe('placed');
      expect((await as(kitchen).post(order.path('accept')).expect(409)).body.error.code).toBe('allergies_unread');
      expect(await statusOf((await placeOrder(['burger'], undefined, 'test_decline')).id)).toBe('cancelled');
    });
  });

  describe('the times on the customer’s page', () => {
    const view = async (id: string) => (await request(app.getHttpServer()).get(`/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(200)).body.data;
    const names = (order: { steps: { status: string }[] }) => order.steps.map((s) => s.status);

    it('each step has its time; an undone step loses it, and gets a new one when it is done again', async () => {
      const order = await placeOrder(['burger']);
      const lineIds = [order.line('burger')];
      const first = await view(order.id);
      expect(names(first)).toEqual(['placed']);
      expect(first.expected).toEqual({ from: first.collectionAt, until: first.collectionAt, late: false, was: null });
      await as(kitchen).post(order.path('accept')).expect(200);
      await as(kitchen).post(order.path('prep'), { lineIds, to: 'preparing' }).expect(200);
      const cooking = await view(order.id);
      expect(names(cooking)).toEqual(['placed', 'accepted', 'preparing']);
      expect(cooking.steps[0]).toEqual(first.steps[0]);
      expect(JSON.stringify(cooking.steps)).not.toContain('actor'); // never who did it

      await as(kitchen).post(order.path('undo'), { step: 'prep', from: 'preparing', lines: [{ id: lineIds[0], to: 'waiting' }] }).expect(200);
      expect((await view(order.id)).steps).toEqual(cooking.steps.slice(0, 2));
      await as(kitchen).post(order.path('prep'), { lineIds, to: 'ready' }).expect(200);
      const ready = await view(order.id);
      expect(names(ready)).toEqual(['placed', 'accepted', 'ready']);
      expect(ready.expected).toBeNull();
      await as(kitchen).post(order.path('complete')).expect(200);
      expect(names(await view(order.id))).toEqual(['placed', 'accepted', 'ready', 'completed']);
    });

    it('says when it is late by the server’s clock, and when it was cancelled', async () => {
      const order = await placeOrder(['burger']);
      const { collectionAt } = await view(order.id);
      const clock = vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(Date.parse(collectionAt) + 1));
      const was = { from: collectionAt, until: collectionAt };
      const later = new Date(Date.parse(collectionAt) + 10 * 60_000).toISOString();
      expect((await view(order.id)).expected).toEqual({ from: later, until: later, late: false, was });
      clock.mockReturnValue(new Date(Date.parse(collectionAt) + 30 * 60_000 + 1));
      expect((await view(order.id)).expected).toMatchObject({ late: true, was });
      clock.mockReturnValue(new Date('2026-12-15T12:00:00Z'));
      await as(admin).post(order.path('cancel'), { reason: 'sold_out' }).expect(200);
      const cancelled = await view(order.id);
      expect(names(cancelled)).toEqual(['placed', 'cancelled']);
      expect(cancelled.expected).toBeNull();
    });
  });

  it('says until when a new order can wait: five minutes, or until cooking has to start; gone once accepted', async () => {
    const soon = await placeOrder(['burger'], '2026-12-15T12:30:00.000Z');
    const later = await placeOrder(['burger'], '2026-12-15T19:00:00.000Z');
    const answerBy = async (id: string) => (await board()).orders.find((o: { id: string }) => o.id === id).answerBy;
    await prisma.order.updateMany({ where: { id: { in: [soon.id, later.id] } }, data: { createdAt: new Date('2026-12-15T12:07:00Z') } });
    expect(await answerBy(soon.id)).toBe('2026-12-15T12:12:00.000Z');
    expect(await answerBy(later.id)).toBe('2026-12-15T18:40:00.000Z');
    await as(kitchen).post(soon.path('accept')).expect(200);
    expect(await answerBy(soon.id)).toBeNull();
    for (const o of [soon, later]) await as(admin).post(o.path('cancel'), { reason: 'other' }).expect(200);
  });

  describe('how long it takes', () => {
    const wait = async () => (await board()).location.wait;
    const slots = async () => (await request(app.getHttpServer()).get(`/v1/storefront/${a.tenant.slug}/locations/main/collection-slots`).expect(200)).body.data;
    const rule = (busyOrders: number | null, minutes: number | null) => prisma.location.update({ where: { id: a.location.id }, data: { busyOrders, busyMinutes: minutes } });
    const extra = (minutes: number, token: string | null = kitchen) => as(token).put(at(a, 'extra-time'), { minutes });
    const page = async (id: string) => (await request(app.getHttpServer()).get(`/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(200)).body.data;
    const first = '2026-12-15T12:30:00.000Z';
    afterEach(async () => {
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T12:00:00Z'));
      await rule(null, null);
      await extra(0).expect(200);
    });

    it('follows the open orders: later times to choose, and a customer who was already paying keeps theirs', async () => {
      const { openOrders } = await wait();
      await rule(openOrders + 1, 20); // the next order is the one that makes it busy
      expect(await slots()).toMatchObject({ busyMinutes: null, days: [{ slots: expect.arrayContaining([first]) }] });
      const order = await placeOrder(['burger']);
      expect(await wait()).toEqual({ minutes: 40, openOrders: openOrders + 1, extra: null });
      const busy = await slots();
      expect(busy.busyMinutes).toBe(40);
      expect(busy.days[0].slots[0]).toBe('2026-12-15T12:45:00.000Z');
      const paying = await placeOrder(['burger'], first); // they saw 12:30 a moment ago
      for (const o of [order, paying]) await as(admin).post(o.path('cancel'), { reason: 'other' }).expect(200);
      expect(await wait()).toMatchObject({ minutes: 20, openOrders });
    });

    it('staff add time to all new orders; it ends by itself after an hour, and is in the log once', async () => {
      const until = '2026-12-15T13:00:00.000Z';
      expect((await extra(30).expect(200)).body.data.wait).toMatchObject({ minutes: 50, extra: { minutes: 30, until } });
      await extra(30).expect(200);
      expect(await prisma.auditEvent.count({ where: { tenantId: a.tenant.id, action: 'location.extra_time_set', changes: { equals: { minutes: 30 } } } })).toBe(1);
      expect((await slots()).days[0].slots[0]).toBe('2026-12-15T13:00:00.000Z');
      await expect(placeOrder(['burger'], first)).rejects.toThrow('slot_unavailable');
      expect((await slots()).busyMinutes).toBe(50);
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T22:30:00Z')); // closed, though the extra time still counts
      await extra(30).expect(200);
      expect((await slots()).busyMinutes).toBeNull();
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date(until));
      await extra(30).expect(200);
      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T14:00:00Z'));
      expect(await wait()).toMatchObject({ minutes: 20, extra: null });
    });

    it('staff give one order another time: the customer sees it and what was said first; the first time can come back', async () => {
      const order = await placeOrder(['burger']);
      const was = '2026-12-15T13:00:00.000Z';
      const now = '2026-12-15T13:20:00.000Z';
      const delay = (minutes: number) => as(kitchen).put(order.path('delay'), { minutes });
      expect((await delay(20).expect(200)).body.data).toMatchObject({ collectionAt: now, promisedAt: was });
      expect((await delay(20).expect(200)).body.data).toMatchObject({ collectionAt: now }); // a double tap adds nothing
      expect((await page(order.id)).expected).toEqual({ from: now, until: now, late: false, was: { from: was, until: was } });
      expect(await prisma.auditEvent.count({ where: { entityId: order.id, action: 'order.time_changed' } })).toBe(1);
      expect((await delay(0).expect(200)).body.data).toMatchObject({ collectionAt: was, promisedAt: was });
      expect((await page(order.id)).expected).toMatchObject({ from: was, was: null });

      vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T13:15:00Z'));
      await delay(10).expect(409); // 13:10 has passed
      await delay(30).expect(200);
      await as(kitchen).post(order.path('accept')).expect(200);
      await as(kitchen).post(order.path('prep'), { lineIds: [order.line('burger')], to: 'ready' }).expect(200);
      await delay(40).expect(409); // cooked
    });

    it('is for admins and the kitchen’s own staff', async () => {
      const order = await placeOrder(['burger']);
      const driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
      const elsewhere = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', []));
      for (const [token, status] of [[null, 401], [driver, 403], [elsewhere, 404], [adminB, 404]] as const) {
        await extra(10, token).expect(status);
        await as(token).put(order.path('delay'), { minutes: 10 }).expect(status);
      }
      for (const minutes of [-1, 61, 1.5, null]) await as(kitchen).put(at(a, 'extra-time'), { minutes }).expect(400);
      for (const minutes of [-1, 241, 1.5, null]) await as(kitchen).put(order.path('delay'), { minutes }).expect(400);
      await as(admin).put(order.path('delay'), { minutes: 10 }).expect(200);
    });
  });

  describe('writing to the customer', () => {
    const say = (text = 'About 10 minutes late.', key: string = randomUUID()) => ({ text, key });
    const customer = async (id: string) => (await request(app.getHttpServer()).get(`/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(200)).body.data.kitchenMessages;

    it('shows on the order’s page until the order is finished; a double tap sends one', async () => {
      const order = await placeOrder(['burger']);
      const message = say();
      for (const res of await Promise.all([1, 2, 3].map(() => as(kitchen).post(order.path('kitchen-messages'), message)))) expect(res.status).toBe(200);
      const shown = { id: expect.any(String), text: message.text, at: '2026-12-15T12:00:00.000Z' };
      expect(await customer(order.id)).toEqual([shown]);
      expect((await board()).orders.find((o: { id: string }) => o.id === order.id).messages).toEqual([shown]);
      await as(kitchen).post(order.path('kitchen-messages'), say('Something else', message.key)).expect(409);
      const log = await prisma.auditEvent.findMany({ where: { entityId: order.id, action: 'order.kitchen_message_sent' } });
      expect(log).toHaveLength(1);
      expect(JSON.stringify(log)).not.toContain('late');

      await as(admin).post(order.path('cancel'), { reason: 'customer_asked' }).expect(200);
      expect(await customer(order.id)).toEqual([]); // the link may be shared
      await as(kitchen).post(order.path('kitchen-messages'), say()).expect(409);
      expect((await as(kitchen).get(`/v1/orders/${order.id}`).expect(200)).body.data.messages).toHaveLength(1); // staff can still look it up
    });

    it('refuses other tenants, other kitchens, drivers, signed-out callers, bad input, too many, and orders without a page', async () => {
      const order = await placeOrder(['burger']);
      const path = order.path('kitchen-messages');
      const driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
      const elsewhere = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', []));
      await as(null).post(path, say()).expect(401);
      await as(driver).post(path, say()).expect(403);
      await as(elsewhere).post(path, say()).expect(404);
      await as(adminB).post(path, say()).expect(404);
      for (const body of [say('   '), say('x'.repeat(301)), say('Hi', 'no-key'), { text: 'Hi' }]) await as(kitchen).post(path, body).expect(400);
      expect(await customer(order.id)).toEqual([]);
      const { id: actorUserId } = await prisma.staffUser.findFirstOrThrow({ where: { tenantId: a.tenant.id } });
      await prisma.kitchenMessage.createMany({ data: Array.from({ length: 20 }, () => ({ ...say(), tenantId: a.tenant.id, orderId: order.id, actorUserId })) });
      await as(kitchen).post(path, say()).expect(409);
      await prisma.kitchenMessage.deleteMany({ where: { orderId: order.id } });
      await prisma.order.update({ where: { id: order.id }, data: { channel: 'phone' } });
      await as(kitchen).post(path, say()).expect(409);
    });
  });

  describe('order list', () => {
    it('open orders come soonest first, in pages', async () => {
      const soon = await placeOrder(['burger'], '2026-12-15T12:30:00.000Z');
      const first = (await as(kitchen).get('/v1/orders?limit=2').expect(200)).body.data;
      expect(first.orders[0]).toMatchObject({ id: soon.id, customerName: 'Test Customer', brandNames: ['Kds Burgers'], itemCount: 1 });
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page: { orders: { id: string }[]; nextCursor: string | null } = (
          await as(kitchen).get(`/v1/orders?limit=2${cursor ? `&cursor=${cursor}` : ''}`).expect(200)
        ).body.data;
        seen.push(...page.orders.map((o) => o.id));
        cursor = page.nextCursor;
      } while (cursor);
      const open = await prisma.order.count({ where: { tenantId: a.tenant.id, status: { in: ['placed', 'accepted', 'preparing', 'ready'] } } });
      expect(new Set(seen).size).toBe(open);
      expect(seen).toHaveLength(open);
    });

    it('closed orders are separate, and unknown filters are refused', async () => {
      const { orders } = (await as(admin).get('/v1/orders?view=closed').expect(200)).body.data;
      expect(new Set(orders.map((o: { status: string }) => o.status))).toEqual(new Set(['completed', 'cancelled']));
      await as(admin).get('/v1/orders?view=everything').expect(400);
    });
  });

  it('AC-07: another tenant sees and changes nothing; signed out 401', async () => {
    const order = await placeOrder(['burger']);
    const detail = `/v1/orders/${order.id}`;
    for (const path of [detail, at(a, 'kitchen-board')]) {
      await as(adminB).get(path).expect(404);
      await as(null).get(path).expect(401);
    }
    for (const step of ['accept', 'complete']) {
      await as(adminB).post(order.path(step)).expect(404);
      await as(null).post(order.path(step)).expect(401);
    }
    await as(adminB).post(order.path('prep'), { lineIds: [order.line('burger')], to: 'ready' }).expect(404);
    await as(null).get('/v1/orders').expect(401);
    expect((await as(adminB).get('/v1/orders').expect(200)).body.data.orders).toEqual([]);
    expect((await as(adminB).get(`/v1/orders?locationId=${a.location.id}`).expect(200)).body.data.orders).toEqual([]);
    expect(await statusOf(order.id)).toBe('placed');
  });
});
