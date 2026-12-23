import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { OfferWording } from '../src/customers/offer-consent.js';
import type { OrderStatus } from '../src/generated/prisma/enums.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

describe('customer list and offers (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let adminB: string;
  let kitchen: string;
  let driver: string;
  let productIds: string[];
  let wording: OfferWording;

  const http = () => request(app.getHttpServer());
  const base = (t: Tenant = a) => `/v1/storefront/${t.tenant.slug}/account`;
  const bearer = (token: string) => `Bearer ${token}`;
  const search = (body: object = {}, token = admin) => http().post('/v1/customers/search').set('Authorization', bearer(token)).send(body);
  const names = async (body: object) => (await search(body).expect(200)).body.data.customers.map((c: { name: string }) => c.name).sort();
  const detail = (id: string, token = admin) => http().get(`/v1/customers/${id}`).set('Authorization', bearer(token));
  const stop = (id: string, channel: string, token = admin) => http().post(`/v1/customers/${id}/stop-offers`).set('Authorization', bearer(token)).send({ channel });
  const setOffers = (token: string, body: object) => http().put(`${base()}/offers`).set('Authorization', bearer(token)).send(body);
  const signUp = (extra: object = {}, t: Tenant = a) => {
    const who = { name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url'), ...extra };
    return { who, req: http().post(`${base(t)}/sign-up`).send(who) };
  };
  const join = async (extra: object = {}, t: Tenant = a) => {
    const { who, req } = signUp(extra, t);
    const { token, customer } = (await req.expect(201)).body.data;
    return { ...who, token: token as string, id: customer.id as string };
  };
  /** Straight into the database: what is tested here is the adding up, not the ordering. */
  const ordered = async (customerId: string, createdAt: Date, totalPence: number, over: { status?: OrderStatus; cancelReason?: 'sold_out'; brand?: number; pointsEarned?: number } = {}) => {
    const { brand = 0, status = 'completed', ...rest } = over;
    const tenantId = a.tenant.id;
    const line = { tenantId, brandId: a.brands[brand].id, productId: productIds[brand], productName: 'Dish', unitPricePence: totalPence, quantity: 1, vatRateBps: 2000, lineTotalPence: totalPence };
    const { id: orderId } = await prisma.order.create({
      data: {
        tenantId, locationId: a.location.id, customerId, status, createdAt, collectionAt: createdAt, customerName: 'Test', customerPhone: '07700900123', allergies: 'peanuts',
        subtotalPence: totalPence, vatPence: 0, totalPence, idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64), ...rest,
      },
    });
    await prisma.orderLine.create({ data: { ...line, orderId } });
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'crm', ['Crm Rice', 'Crm Buns']);
    b = await createTenant(prisma, 'crm-other', []);
    const tenantId = a.tenant.id;
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen'));
    driver = await signIn(app, await createStaff(prisma, tenantId, 'driver'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    productIds = [];
    for (const { id: brandId } of a.brands) {
      const category = await prisma.category.create({ data: { tenantId, brandId, name: 'All' } });
      productIds.push((await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Dish', pricePence: 500, allergens: [] } })).id);
    }
    wording = (await http().get(`${base()}/offer-wording`).expect(200)).body.data;
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('permission for offers', () => {
    it('names the business in the wording, which anyone can read before signing up', async () => {
      expect(wording).toEqual({ version: expect.any(String), email: expect.stringContaining(a.tenant.name), sms: expect.stringContaining(a.tenant.name) });
      expect((await http().get(`${base(b)}/offer-wording`).expect(200)).body.data.version).not.toBe(wording.version);
      await http().get('/v1/storefront/no-such-shop/account/offer-wording').expect(404);
    });

    it('is never assumed: no boxes, or empty boxes, is no', async () => {
      const without = await join();
      const empty = await join({ offers: { version: wording.version, email: false, sms: false } });
      for (const { token, id } of [without, empty]) {
        expect((await http().get(base()).set('Authorization', bearer(token)).expect(200)).body.data.offers).toEqual({ email: false, sms: false });
        expect(await prisma.offerConsent.count({ where: { customerId: id } })).toBe(0);
      }
    });

    it('keeps the words, the time and the place of every yes and no', async () => {
      const { token, id } = await join({ offers: { version: wording.version, email: true, sms: false } });
      const changed = await setOffers(token, { version: wording.version, email: false, sms: true }).expect(200);
      expect(changed.body.data.offers).toEqual({ email: false, sms: true });
      await setOffers(token, { version: wording.version, email: false, sms: true }).expect(200); // nothing new, so nothing kept
      const { consents } = (await detail(id).expect(200)).body.data;
      const at = expect.any(String);
      expect(consents).toEqual([
        { channel: 'sms', granted: true, wording: wording.sms, source: 'account', by: null, at },
        { channel: 'email', granted: false, wording: wording.email, source: 'account', by: null, at },
        { channel: 'email', granted: true, wording: wording.email, source: 'sign_up', by: null, at },
      ]);
    });

    it('refuses a yes to words that have changed, without making the account, but always takes a no', async () => {
      const { who, req } = signUp({ offers: { version: 'old', email: true, sms: false } });
      await req.expect(409);
      expect(await prisma.customer.count({ where: { tenantId: a.tenant.id, email: who.email } })).toBe(0);
      const { token } = await join({ offers: { version: wording.version, email: true, sms: true } });
      await setOffers(token, { version: 'old', email: true, sms: false }).expect(409);
      expect((await setOffers(token, { version: 'old', email: false, sms: false }).expect(200)).body.data.offers).toEqual({ email: false, sms: false });
    });

    it('needs the customer’s own session, of this shop', async () => {
      const body = { version: wording.version, email: true, sms: true };
      const other = await join({}, b);
      await http().put(`${base()}/offers`).send(body).expect(401);
      await setOffers(other.token, body).expect(401);
      await setOffers(admin, body).expect(401);
      await setOffers((await join()).token, { ...body, customerId: other.id }).expect(400);
    });

    it('lets staff stop offers, never start them, and records who did', async () => {
      const { id, name } = await join({ offers: { version: wording.version, email: true, sms: true } });
      const after = (await stop(id, 'email').expect(200)).body.data;
      expect(after.offers).toEqual({ email: false, sms: true });
      expect(after.consents[0]).toMatchObject({ channel: 'email', granted: false, source: 'staff', by: 'Test admin' });
      expect((await stop(id, 'email').expect(200)).body.data.consents).toHaveLength(3);
      expect(await prisma.auditEvent.findMany({ where: { entityId: id }, select: { action: true, changes: true } })).toEqual([{ action: 'customer.offers_stopped', changes: { channel: 'email' } }]);
      const log = await http().get('/v1/audit-events?area=customers').set('Authorization', bearer(admin)).expect(200);
      expect(log.body.data.events[0]).toMatchObject({ action: 'customer.offers_stopped', subject: name });
      await http().post(`/v1/customers/${id}/stop-offers`).set('Authorization', bearer(admin)).send({ channel: 'sms', granted: true }).expect(400);
      // The database refuses it too.
      const user = await prisma.staffUser.findFirstOrThrow({ where: { tenantId: a.tenant.id, role: 'admin' } });
      await expect(
        prisma.offerConsent.create({ data: { tenantId: a.tenant.id, customerId: id, channel: 'email', granted: true, wording: 'x', source: 'staff', actorUserId: user.id } }),
      ).rejects.toThrow();
    });

    it('goes when the account goes', async () => {
      const { id, token, password } = await join({ name: 'Leaving Soon', offers: { version: wording.version, email: true, sms: false } });
      await stop(id, 'email').expect(200);
      await http().post(`${base()}/delete`).set('Authorization', bearer(token)).send({ password }).expect(204);
      expect(await prisma.offerConsent.count({ where: { customerId: id } })).toBe(0);
      expect(await names({ search: 'Leaving' })).toEqual([]);
      await detail(id).expect(404);
      const log = await http().get('/v1/audit-events?area=customers').set('Authorization', bearer(admin)).expect(200);
      expect(log.body.data.events[0]).toMatchObject({ action: 'customer.offers_stopped', subject: null });
    });
  });

  describe('the list', () => {
    const mark = randomUUID().slice(0, 8); // so other tests' customers don't count
    let regular: Awaited<ReturnType<typeof join>>;
    let away: Awaited<ReturnType<typeof join>>;

    beforeAll(async () => {
      regular = await join({ name: `Rita ${mark}`, offers: { version: wording.version, email: true, sms: true } });
      away = await join({ name: `Alan ${mark}`, offers: { version: wording.version, email: false, sms: true } });
      const fresh = await join({ name: `Nina 100% ${mark}` });
      await prisma.customer.update({ where: { id: regular.id }, data: { createdAt: daysAgo(200), phone: '+447700900456', birthDay: 15, birthMonth: 12 } });
      await prisma.customer.update({ where: { id: away.id }, data: { createdAt: daysAgo(200) } });
      await prisma.customer.update({ where: { id: fresh.id }, data: { createdAt: daysAgo(5) } });
      await ordered(regular.id, daysAgo(80), 1000, { brand: 1, pointsEarned: 100 });
      await ordered(regular.id, daysAgo(40), 700, { brand: 1 });
      await ordered(regular.id, daysAgo(3), 500);
      await ordered(regular.id, daysAgo(2), 9000, { status: 'cancelled', cancelReason: 'sold_out' });
      await ordered(regular.id, daysAgo(1), 8000, { status: 'pending_payment' });
      for (const days of [150, 140, 61]) await ordered(away.id, daysAgo(days), 400);
    });

    it('adds up only orders that were paid and not cancelled', async () => {
      const { customers, rules } = (await search({ search: regular.name }).expect(200)).body.data;
      expect(customers).toEqual([
        {
          id: regular.id, name: regular.name, email: regular.email, phone: '+447700900456', joinedAt: daysAgo(200).toISOString(),
          orders: 3, spentPence: 2200, lastOrderAt: daysAgo(3).toISOString(), offers: { email: true, sms: true },
        },
      ]);
      expect(rules).toEqual({ regularOrders: 3, regularDays: 90, newDays: 30, awayDays: 60 });
    });

    it('shows regulars, new customers, those who stayed away and those who said yes', async () => {
      const [alan, nina, rita] = [away.name, `Nina 100% ${mark}`, regular.name];
      expect(await names({ search: mark })).toEqual([alan, nina, rita]);
      expect(await names({ search: mark, view: 'regular' })).toEqual([rita]);
      expect(await names({ search: mark, view: 'new' })).toEqual([nina]);
      expect(await names({ search: mark, view: 'away' })).toEqual([alan]);
      expect(await names({ search: mark, view: 'email' })).toEqual([rita]);
      expect(await names({ search: mark, view: 'sms' })).toEqual([rita]); // Alan said yes, but gave no number
      await search({ view: 'vip' }).expect(400);
    });

    it('finds people by name, email or phone, however the number is written, and takes signs literally', async () => {
      for (const text of [regular.name.toUpperCase(), regular.email, '07700 900456', '+44 7700 900456']) expect(await names({ search: text })).toContain(regular.name);
      expect(await names({ search: `0% ${mark}` })).toEqual([`Nina 100% ${mark}`]);
      expect(await names({ search: `%${mark}` })).toEqual([]);
      expect(await names({ search: "'; DROP TABLE customers; --" })).toEqual([]);
    });

    it('comes in pages, newest account first', async () => {
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const { customers, nextCursor } = (await search({ search: mark, limit: 1, cursor }).expect(200)).body.data;
        expect(customers).toHaveLength(1);
        seen.push(customers[0].name);
        cursor = nextCursor ?? undefined;
      } while (cursor);
      expect(seen).toEqual([`Nina 100% ${mark}`, away.name, regular.name]);
    });

    it('shows one customer, without birthday or allergies', async () => {
      const loyalty = { isActive: true, pointsPerPound: 10, rewardPoints: 100, rewardPence: 100, birthdayPercent: 10, birthdayDaysAround: 2, nthOrder: 5, nthOrderPercent: 5 };
      await prisma.loyaltySettings.create({ data: { tenantId: a.tenant.id, ...loyalty } });
      const res = await detail(regular.id).expect(200);
      const { data } = res.body;
      expect(data).toMatchObject({ name: regular.name, orders: 3, spentPence: 2200, favouriteBrand: 'Crm Buns', points: 100 });
      expect(data.recentOrders.map((o: { totalPence: number; status: string }) => [o.totalPence, o.status])).toEqual([[9000, 'cancelled'], [500, 'completed'], [700, 'completed'], [1000, 'completed']]);
      expect(data.recentOrders[1]).toEqual({
        id: expect.any(String), reference: expect.any(String), status: 'completed', isDelivery: false, createdAt: daysAgo(3).toISOString(),
        locationName: a.location.name, brandNames: ['Crm Rice'], totalPence: 500,
      });
      expect(JSON.stringify(res.body)).not.toMatch(/birth|allerg|peanut|password/i);
    });

    it('is for admins of this business only', async () => {
      for (const token of [kitchen, driver]) {
        await search({}, token).expect(403);
        await detail(regular.id, token).expect(403);
        await stop(regular.id, 'email', token).expect(403);
      }
      await search({}, regular.token).expect(401);
      await http().post('/v1/customers/search').send({}).expect(401);
      expect((await search({ search: mark }, adminB).expect(200)).body.data.customers).toEqual([]);
      await detail(regular.id, adminB).expect(404);
      await stop(regular.id, 'email', adminB).expect(404);
      expect((await detail(regular.id).expect(200)).body.data.offers).toEqual({ email: true, sms: true });
    });
  });
});
