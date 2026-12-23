import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import type { CateringItemView, QuoteView } from '../src/catering/quotes.schemas.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
const NOW = new Date('2026-07-14T23:30:00Z'); // already the 15th in London

describe('catering quotes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let clock: MockInstance;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let adminB: string;
  let kitchen: string;
  let driver: string;
  let food: CateringItemView;
  let drinks: CateringItemView;
  let delivery: CateringItemView;

  const call = (method: 'get' | 'post' | 'put', path: string, body?: object, token: string | null = admin) => {
    const req = request(app.getHttpServer())[method](`/v1${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const add = async (over: object, token = admin): Promise<CateringItemView> => (await call('post', '/catering-menu/items', { name: `Item ${randomUUID().slice(0, 8)}`, ...over }, token).expect(201)).body.data;
  const enquire = async (over: object = {}, t = a) =>
    (
      await prisma.cateringEnquiry.create({
        data: {
          tenantId: t.tenant.id, idempotencyKey: randomUUID(), eventType: 'wedding', eventDate: new Date('2026-08-20T00:00:00Z'), guests: 40, venue: 'Village hall',
          dietaryNeeds: 'peanuts', customerName: 'Secret Person', customerPhone: '07700900123', customerEmail: 'secret@example.test', ...over,
        },
      })
    ).id;
  const choice = (over: object = {}) => ({ guests: 40, packageId: food.id, extraIds: [drinks.id, delivery.id], ...over });
  const quote = (id: string, over: object = {}, token = admin) => call('post', `/catering-enquiries/${id}/quotes`, { ...choice(), message: 'See you there.', version: 1, expectedTotalPence: 64_000, ...over }, token);
  const quoted = async (id: string, over: object = {}): Promise<QuoteView> => (await quote(id, over).expect(201)).body.data.quotes[0];
  const detail = async (id: string) => (await call('get', `/catering-enquiries/${id}`).expect(200)).body.data;
  const link = (token: string, t = a) => `/storefront/${t.tenant.slug}/catering-quotes/${token}`;
  const view = async (token: string) => (await call('get', link(token), undefined, null).expect(200)).body.data;
  const answer = (token: string, value: string) => call('post', `${link(token)}/answer`, { answer: value }, null);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    clock = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'quote', []);
    b = await createTenant(prisma, 'quoteother', []);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    food = await add({ kind: 'package', name: 'Feast', description: 'Lots', pricePence: 1350, minGuests: 20 });
    drinks = await add({ kind: 'per_guest', name: 'Drinks', pricePence: 175 });
    delivery = await add({ kind: 'fixed', name: 'Delivery', pricePence: 3000, minGuests: 99 });
  });
  beforeEach(() => void clock.mockReturnValue(NOW));
  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('keeps packages and extras, with names used once and changes in the activity log', async () => {
    const menu = (await call('get', '/catering-menu').expect(200)).body.data;
    expect(menu.settings).toEqual({ depositPercent: 30, validDays: 14, vatRateBps: 2000 });
    expect(menu.items.map((i: CateringItemView) => i.name)).toEqual(['Feast', 'Drinks', 'Delivery']);
    expect(delivery.minGuests).toBe(1); // only a package has a minimum
    await call('post', '/catering-menu/items', { kind: 'fixed', name: 'Feast', pricePence: 100 }).expect(409);
    const wrong = await call('post', '/catering-menu/items', { kind: 'free', name: ' ', pricePence: 0, minGuests: 0 }).expect(400);
    expect(wrong.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['kind', 'minGuests', 'name', 'pricePence']);
    const log = (await call('get', '/audit-events?area=customers').expect(200)).body.data.events;
    expect(log.map((e: { action: string; subject: string }) => [e.action, e.subject])).toContainEqual(['catering_item.created', 'Feast']);
  });

  it('adds up a quote, moves the enquiry on, and lists it', async () => {
    const id = await enquire();
    const preview = (await call('post', `/catering-enquiries/${id}/quotes/preview`, choice()).expect(200)).body.data;
    expect(preview).toMatchObject({ guests: 40, perGuestPence: 1525, totalPence: 64_000, vatPence: 10_667, depositPence: 19_200, balancePence: 44_800 });
    expect((await detail(id)).quotes).toEqual([]);
    const made = await quoted(id);
    expect(made).toMatchObject({ ...preview, version: 1, state: 'open', message: 'See you there.', validUntil: '2026-07-29', by: 'Test admin', answeredAt: null });
    const after = await detail(id);
    expect(after).toMatchObject({ status: 'contacted', quote: { state: 'open', totalPence: 64_000 } });
    expect(after.history).toEqual([{ status: 'contacted', note: 'Made quote 1: £640.00.', at: expect.any(String), by: 'Test admin' }]);
    const audited = await prisma.auditEvent.findMany({ where: { entityId: id }, select: { action: true, changes: true } });
    expect(audited).toEqual([{ action: 'catering_enquiry.quoted', changes: { version: 1, totalPence: 64_000 } }]);
  });

  it('refuses what doesn’t add up', async () => {
    const id = await enquire();
    const other = await add({ kind: 'package', pricePence: 500 }, adminB);
    const off = await add({ kind: 'per_guest', pricePence: 100 });
    await call('put', `/catering-menu/items/${off.id}`, { name: off.name, description: '', pricePence: 100, minGuests: 1, isActive: false }).expect(200);
    const problem = async (over: object) => (await call('post', `/catering-enquiries/${id}/quotes/preview`, choice(over)).expect(400)).body.error.details[0].path;
    expect(await problem({ guests: 19 })).toBe('guests');
    expect(await problem({ guests: 5001 })).toBe('guests');
    expect(await problem({ packageId: drinks.id })).toBe('packageId');
    expect(await problem({ packageId: other.id })).toBe('packageId'); // another business
    expect(await problem({ extraIds: [off.id] })).toBe('extraIds');
    expect(await problem({ extraIds: [food.id] })).toBe('extraIds');
    expect(await problem({ extraIds: [drinks.id, drinks.id] })).toBe('extraIds');
    expect(await problem({ depositPercent: 0 })).toBe('');
    await quote(id, { expectedTotalPence: 63_999 }).expect(409);
    await quote(id, { version: 2 }).expect(409);
    expect((await detail(id)).quotes).toEqual([]);
    await quote(await enquire({ eventDate: new Date('2026-07-14T00:00:00Z') })).expect(409); // yesterday in London
    await quote(await enquire({ status: 'lost' })).expect(409);
  });

  it('pressed many times at once makes one quote', async () => {
    const id = await enquire();
    const all = await Promise.all(Array.from({ length: 5 }, () => quote(id)));
    expect(all.map((r) => r.status).sort((x, y) => x - y)).toEqual([201, 409, 409, 409, 409]);
    expect((await detail(id)).quotes).toHaveLength(1);
  });

  it('keeps its price when the packages and rules change', async () => {
    const id = await enquire({ eventDate: new Date('2026-07-20T00:00:00Z') });
    const pack = await add({ kind: 'package', pricePence: 1000 });
    const { token } = await quoted(id, { packageId: pack.id, extraIds: [], expectedTotalPence: 40_000 });
    const before = await view(token);
    expect(before.quote.validUntil).toBe('2026-07-20'); // never after the event
    await call('put', `/catering-menu/items/${pack.id}`, { name: 'New name', description: '', pricePence: 9999, minGuests: 100, isActive: false }).expect(200);
    await call('put', '/catering-menu/settings', { depositPercent: 0, validDays: 1, vatRateBps: 0 }).expect(200);
    expect(await view(token)).toEqual(before);
    await call('put', '/catering-menu/settings', { depositPercent: 30, validDays: 14, vatRateBps: 2000 }).expect(200);
    await call('put', '/catering-menu/settings', { depositPercent: 101, validDays: 0, vatRateBps: -1 }).expect(400);
  });

  it('the link shows the quote and nothing about the person', async () => {
    const { token } = await quoted(await enquire());
    const seen = await view(token);
    expect(seen).toMatchObject({ state: 'open', business: a.tenant.name, reference: expect.stringMatching(/^[0-9A-F]{6}$/), quote: { version: 1, eventType: 'wedding', eventDate: '2026-08-20', venue: 'Village hall', totalPence: 64_000 } });
    expect(JSON.stringify(seen)).not.toMatch(/secret|07700|peanut|tenant|Test admin/i);
    await call('get', link(token, b), undefined, null).expect(404);
    await call('get', link('x'.repeat(43)), undefined, null).expect(404);
    await call('get', link('short'), undefined, null).expect(400);
    await call('post', `${link(token, b)}/answer`, { answer: 'accepted' }, null).expect(404);
  });

  it('accepting sets the enquiry to going ahead, once and for good', async () => {
    const id = await enquire();
    const { token } = await quoted(id);
    await answer(token, 'maybe').expect(400);
    const both = await Promise.all([answer(token, 'accepted'), answer(token, 'accepted')]);
    expect(both.map((r) => [r.status, r.body.data.state])).toEqual([[200, 'accepted'], [200, 'accepted']]);
    await answer(token, 'declined').expect(409);
    const after = await detail(id);
    expect(after).toMatchObject({ status: 'won', quote: { state: 'accepted' } });
    expect(after.history.slice(1)).toEqual([{ status: 'won', note: 'Accepted quote 1: £640.00.', at: expect.any(String), by: null }]);
    await quote(id, { version: 2 }).expect(409);
    await call('post', `/catering-enquiries/${id}/updates`, { status: 'contacted', note: '' }).expect(200);
    await quote(id, { version: 2 }).expect(409); // also after setting it back
    await call('post', `/catering-enquiries/${id}/updates`, { status: 'lost', note: 'Called off.' }).expect(200);
    expect(await view(token)).toMatchObject({ state: 'closed', quote: null });
  });

  it('declining leaves room for a new quote; the old link then shows no prices', async () => {
    const id = await enquire();
    const first = await quoted(id);
    expect((await answer(first.token, 'declined').expect(200)).body.data.state).toBe('declined');
    expect(await detail(id)).toMatchObject({ status: 'contacted', quote: { state: 'declined' } });
    await answer(first.token, 'accepted').expect(409);
    const second = await quoted(id, { version: 2, extraIds: [], expectedTotalPence: 54_000 });
    expect(await view(first.token)).toMatchObject({ state: 'replaced', quote: null });
    await answer(first.token, 'accepted').expect(409);
    expect((await detail(id)).quotes.map((q: QuoteView) => [q.version, q.state])).toEqual([[2, 'open'], [1, 'replaced']]);
    await answer(second.token, 'accepted').expect(200);
  });

  it('an old price can’t slip through while a new one is made', async () => {
    const id = await enquire();
    const { token } = await quoted(id);
    const [made, accepted] = await Promise.all([quote(id, { version: 2 }), answer(token, 'accepted')]);
    expect([made.status, accepted.status].sort((x, y) => x - y)).toEqual(made.status === 201 ? [201, 409] : [200, 409]);
  });

  it('runs out after its last day, by the kitchen’s clock, or when the enquiry is finished', async () => {
    const { token } = await quoted(await enquire());
    clock.mockReturnValue(new Date('2026-07-29T22:59:00Z'));
    expect((await view(token)).state).toBe('open');
    clock.mockReturnValue(new Date('2026-07-29T23:01:00Z'));
    expect((await view(token)).state).toBe('expired');
    await answer(token, 'accepted').expect(409);
    clock.mockReturnValue(NOW);
    const id = await enquire();
    const stopped = await quoted(id);
    await call('post', `/catering-enquiries/${id}/updates`, { status: 'lost', note: '' }).expect(200);
    expect(await view(stopped.token)).toMatchObject({ state: 'closed', quote: null });
    await answer(stopped.token, 'accepted').expect(409);
  });

  it('is for admins of this business only', async () => {
    const id = await enquire();
    const item = { name: 'Mine now', description: '', pricePence: 1, minGuests: 1, isActive: true };
    const settings = { depositPercent: 0, validDays: 1, vatRateBps: 0 };
    const tries = (token: string | null) => [
      call('get', '/catering-menu', undefined, token),
      call('post', '/catering-menu/items', { kind: 'fixed', name: 'X', pricePence: 1 }, token),
      call('put', `/catering-menu/items/${food.id}`, item, token),
      call('put', '/catering-menu/settings', settings, token),
      call('post', `/catering-enquiries/${id}/quotes/preview`, choice(), token),
      call('post', `/catering-enquiries/${id}/quotes`, { ...choice(), version: 1, expectedTotalPence: 64_000 }, token),
    ];
    for (const [token, status] of [[null, 401], [kitchen, 403], [driver, 403]] as const) for (const req of tries(token)) await req.expect(status);
    await call('put', `/catering-menu/items/${food.id}`, item, adminB).expect(404);
    await call('post', `/catering-enquiries/${id}/quotes/preview`, choice(), adminB).expect(404);
    await quote(id, {}, adminB).expect(404);
    const menuB = (await call('get', '/catering-menu', undefined, adminB).expect(200)).body.data;
    expect(menuB.items.map((i: CateringItemView) => i.id)).not.toContain(food.id);
    expect((await prisma.cateringItem.findUniqueOrThrow({ where: { id: food.id } })).name).toBe('Feast');
  });
});
