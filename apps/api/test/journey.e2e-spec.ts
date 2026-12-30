import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

/**
 * The Phase 1 goal in one story (docs/requirements/phase-1.md): an admin sets up a kitchen, a customer
 * orders from two brands, the kitchen cooks it and hands it over. Only the API is used: the database
 * provides just the business and its two staff accounts, which have no screens yet.
 */
describe('the whole journey: empty kitchen to collected order (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let shop: Awaited<ReturnType<typeof createTenant>>;
  let admin: string;
  let kitchen: string;
  let chef: TestStaff;

  type Call = { token?: string; body?: object; expect?: number };
  async function api(method: 'get' | 'post' | 'put' | 'patch', path: string, { token, body, expect: status = 200 }: Call = {}) {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    const res = await (body ? req.send(body) : req);
    if (res.status !== status) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.data ?? res.body.error;
  }

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T12:00:00Z')); // a Tuesday
    shop = await createTenant(prisma, 'journey', []);
    admin = await signIn(app, await createStaff(prisma, shop.tenant.id, 'admin'));
    chef = await createStaff(prisma, shop.tenant.id, 'kitchen');
    kitchen = await signIn(app, chef);
  });
  afterAll(async () => {
    if (shop) await deleteTenant(prisma, shop.tenant.id);
    await app.close();
  });

  // About 40 requests in one test: more time than the default 5 seconds.
  it('runs from setting up the kitchen to handing over the food', { timeout: 30_000 }, async () => {
    const make = (path: string, body: object) => api('post', path, { token: admin, body, expect: 201 });
    const companyId = shop.company.id;

    // 1. The admin opens a kitchen with two brands, their menus, stations and opening hours.
    const location = await make('/v1/locations', {
      companyId, name: 'Journey Kitchen', slug: 'journey', addressLine1: '1 Test Street', city: 'Testville', postcode: 'TE1 1ST',
    });
    const at = (rest: string) => `/v1/locations/${location.id}/${rest}`;
    const burgers = await make('/v1/brands', { companyId, name: 'Journey Burgers', slug: 'burgers', primaryColor: '#1a7f37' });
    const curries = await make('/v1/brands', { companyId, name: 'Journey Curries', slug: 'curries', primaryColor: '#6b3fa0' });
    await api('put', at('brands'), { token: admin, body: { brandIds: [burgers.id, curries.id] } });
    const vat = await make('/v1/tax-rates', { name: 'Standard', rateBps: 2000 });
    const extras = await make(`/v1/brands/${burgers.id}/modifier-groups`, {
      name: 'Extras', minSelect: 0, maxSelect: 1, modifiers: [{ name: 'Bacon', priceDeltaPence: 150 }],
    });
    const grills = await make(`/v1/brands/${burgers.id}/categories`, { name: 'Burgers' });
    const pots = await make(`/v1/brands/${curries.id}/categories`, { name: 'Curries' });
    const dish = { taxRateId: vat.id, allergens: ['milk'], allergensConfirmed: true };
    const burger = await make(`/v1/brands/${burgers.id}/products`, {
      ...dish, categoryId: grills.id, name: 'Burger', pricePence: 800, modifierGroupIds: [extras.id],
    });
    await make(`/v1/brands/${curries.id}/products`, { ...dish, categoryId: pots.id, name: 'Curry', pricePence: 1000 });
    const grill = await make(at('stations'), { name: 'Grill' });
    const stove = await make(at('stations'), { name: 'Stove' });
    await api('put', at('station-routes'), {
      token: admin,
      body: { routes: [{ categoryId: grills.id, stationId: grill.id }, { categoryId: pots.id, stationId: stove.id }] },
    });
    await api('put', at('collection-settings'), {
      token: admin,
      body: { leadMinutes: 20, slotMinutes: 15, daysAhead: 0, maxOrders: null, busy: null, hours: [{ weekday: 2, opens: '11:00', closes: '22:00' }] },
    });

    // Kitchen staff only see kitchens they are given.
    await api('get', at('kitchen-board'), { token: kitchen, expect: 404 });
    await api('put', `/v1/staff/${chef.id}`, { token: admin, body: { name: 'Chef', role: 'kitchen', isActive: true, locationIds: [location.id] } });

    // 2. A customer, not signed in, finds the kitchen, reads both menus and fills one basket.
    const site = `/v1/storefront/${shop.tenant.slug}`;
    const here = `${site}/locations/journey`;
    const found = (await api('get', site)).locations.find((l: { slug: string }) => l.slug === 'journey');
    expect(found.brands.map((b: { name: string }) => b.name)).toEqual(['Journey Burgers', 'Journey Curries']);
    const [shownBurger] = (await api('get', `${here}/brands/burgers/menu`)).categories[0].products;
    const [shownCurry] = (await api('get', `${here}/brands/curries/menu`)).categories[0].products;
    expect(shownBurger).toMatchObject({ name: 'Burger', pricePence: 800, allergens: ['milk'] });
    const lines = [
      { productId: shownBurger.id, optionIds: [shownBurger.optionGroups[0].options[0].id], quantity: 2 },
      { productId: shownCurry.id, optionIds: [], quantity: 1 },
    ];
    const basket = await api('post', `${here}/basket`, { body: { lines } });
    expect(basket).toMatchObject({ subtotalPence: 2900, vatPence: 484, canCheckout: true }); // (800 + 150) × 2 + 1000
    const [collectionAt] = (await api('get', `${here}/collection-slots`)).days[0].slots;
    expect(collectionAt).toBe('2026-12-15T12:30:00.000Z');

    // 3. The first payment is declined (AC-03); the second works and stores one order (AC-01).
    const order = (paymentToken: string) => ({
      idempotencyKey: randomUUID(),
      customer: { name: 'Journey Customer', phone: '07700 900123' },
      collectionAt,
      lines,
      expectedTotalPence: basket.subtotalPence,
      paymentToken,
    });
    expect((await api('post', `${here}/orders`, { body: order('test_decline'), expect: 402 })).code).toBe('payment_failed');
    const board = () => api('get', at('kitchen-board'), { token: kitchen });
    expect((await board()).orders).toEqual([]);
    const paid = order('test_approve');
    const placed = await api('post', `${here}/orders`, { body: paid });
    expect(await api('post', `${here}/orders`, { body: paid })).toEqual(placed); // pressed twice (AC-04)

    // 4. The kitchen sees one order, each dish at its station (AC-02, AC-06), and cooks it.
    const { orders } = await board();
    expect(orders).toHaveLength(1);
    const [ticket] = orders;
    expect(ticket).toMatchObject({ id: placed.id, reference: placed.reference, status: 'placed' });
    expect(ticket.lines).toMatchObject([
      { name: 'Burger', options: ['Bacon'], quantity: 2, stationId: grill.id },
      { name: 'Curry', quantity: 1, stationId: stove.id },
    ]);
    const customerSees = async () => (await api('get', `${site}/orders/${placed.id}`)).status;
    const cook = (station: string, to: string) => {
      const lineIds = ticket.lines.filter((l: { stationId: string }) => l.stationId === station).map((l: { id: string }) => l.id);
      return api('post', `/v1/orders/${placed.id}/prep`, { token: kitchen, body: { lineIds, to } });
    };
    expect(await customerSees()).toBe('placed');
    await api('post', `/v1/orders/${placed.id}/accept`, { token: kitchen });
    expect(await customerSees()).toBe('accepted');
    await cook(grill.id, 'preparing');
    await cook(grill.id, 'ready');
    expect(await customerSees()).toBe('preparing'); // the curry isn't done
    await cook(stove.id, 'ready');
    expect(await customerSees()).toBe('ready');
    await api('post', `/v1/orders/${placed.id}/complete`, { token: kitchen });
    expect(await customerSees()).toBe('completed');
    expect((await board()).orders).toEqual([]);

    // 5. Later the burger gets dearer and sells out: the old order keeps its price (AC-08), and the
    //    same basket can't be ordered again (AC-05).
    await api('patch', `/v1/products/${burger.id}`, { token: admin, body: { pricePence: 1200, isAvailable: false } });
    expect((await api('get', `/v1/orders/${placed.id}`, { token: admin })).totalPence).toBe(2900);
    expect((await api('post', `${here}/basket`, { body: { lines } })).canCheckout).toBe(false);
    expect((await api('post', `${here}/orders`, { body: order('test_approve'), expect: 409 })).code).toBe('basket_changed');
    const closed = (await api('get', '/v1/orders?view=closed', { token: admin })).orders;
    expect(closed.map((o: { status: string }) => o.status).sort()).toEqual(['cancelled', 'completed']);
  });
});
