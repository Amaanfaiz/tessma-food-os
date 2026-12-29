import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const SLOT = '2026-12-15T13:00:00.000Z'; // a Tuesday

describe('customer notes and allergies (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let kitchen: string;
  let driver: string;
  let adminB: string;
  let productId: string;

  const call = (method: 'get' | 'post', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const shop = () => `/v1/storefront/${a.tenant.slug}`;
  const line = (note?: string) => ({ productId, optionIds: [], quantity: 1, ...(note === undefined ? {} : { note }) });
  const body = (over: object = {}) => ({
    idempotencyKey: randomUUID(),
    customer: { name: 'Test Customer', phone: '07700 900123' },
    collectionAt: SLOT,
    lines: [line()],
    expectedTotalPence: 1000,
    paymentToken: 'test_approve',
    ...over,
  });
  const checkout = (order: object) => call('post', `${shop()}/locations/main/orders`, null, order);
  const place = async (over: object = {}) => (await checkout(body(over)).expect(200)).body.data.id as string;
  const accept = (id: string, data?: object, token: string | null = kitchen) => call('post', `/v1/orders/${id}/accept`, token, data);
  const detail = async (id: string) => (await call('get', `/v1/orders/${id}`, kitchen).expect(200)).body.data;
  const onScreen = async (id: string) =>
    (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, kitchen).expect(200)).body.data.orders.find((o: { id: string }) => o.id === id);
  const issues = async (over: object) =>
    (await checkout(body(over)).expect(400)).body.error.details.map((d: { path: string; message: string }) => [d.path, d.message]);

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-12-15T12:00:00Z'));
    a = await createTenant(prisma, 'notes', ['Note Rice']);
    b = await createTenant(prisma, 'notesother', []);
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    const tenantId = a.tenant.id;
    const brandId = a.brands[0].id;
    await prisma.openingHours.create({ data: { tenantId, locationId: a.location.id, weekday: 2, opensMinute: 660, closesMinute: 1320 } });
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Bowls' } });
    ({ id: productId } = await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } }));
    await call('post', `/v1/locations/${a.location.id}/delivery-areas`, admin, { name: 'Near', postcodes: ['WA14'], feePence: 199, minOrderPence: 0, minMinutes: 30, maxMinutes: 45 }).expect(201);
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('each dish keeps its own note, on one line, and the price stays the same', async () => {
    const id = await place({ lines: [line('  no onions,\n\n less   spicy '), line(), line('   ')], expectedTotalPence: 3000 });
    const want = ['no onions, less spicy', null, null];
    expect((await onScreen(id)).lines.map((l: { note: string | null }) => l.note)).toEqual(want);
    expect((await detail(id)).lines.map((l: { note: string | null }) => l.note)).toEqual(want);
    expect(await onScreen(id)).toMatchObject({ allergies: null });
    await accept(id).expect(200); // nothing to read, so nothing to confirm
  });

  it('an order with an allergy is only accepted once someone has read it', async () => {
    const id = await place({ allergies: ' peanuts and\nsesame ' });
    expect(await onScreen(id)).toMatchObject({ allergies: 'peanuts and sesame' });
    expect(await detail(id)).toMatchObject({ allergies: 'peanuts and sesame' });
    for (const data of [undefined, {}, { allergiesRead: false }]) {
      expect((await accept(id, data).expect(409)).body.error.code).toBe('allergies_unread');
    }
    await accept(id, { allergiesRead: 'yes' }).expect(400);
    expect((await onScreen(id)).status).toBe('placed');
    const { id: lineId } = (await onScreen(id)).lines[0];
    await call('post', `/v1/orders/${id}/prep`, kitchen, { lineIds: [lineId], to: 'preparing' }).expect(409); // no way round it
    await accept(id, { allergiesRead: true }, adminB).expect(404);
    await accept(id, { allergiesRead: true }, null).expect(401);
    await accept(id, { allergiesRead: true }, driver).expect(403);

    for (let i = 0; i < 2; i++) expect((await accept(id, { allergiesRead: true }).expect(200)).body.data).toMatchObject({ status: 'accepted', allergies: 'peanuts and sesame' });
    await accept(id).expect(200); // already done
    await call('post', `/v1/orders/${id}/undo`, kitchen, { step: 'accept' }).expect(200);
    await accept(id).expect(409); // the next person reads it too
    const audit = await prisma.auditEvent.findMany({ where: { entityId: id } });
    expect(audit.find((e) => e.action === 'order.accepted')).toMatchObject({ changes: { allergiesRead: true } });
    expect(JSON.stringify(audit)).not.toContain('peanuts');
  });

  it('cutlery and napkins are packed only when asked for, and the kitchen sees it', async () => {
    const without = await place();
    expect(await onScreen(without)).toMatchObject({ cutlerySets: 0, napkins: false });
    const order = body({ cutlerySets: 3, napkins: true });
    const { id } = (await checkout(order).expect(200)).body.data;
    for (const seen of [await onScreen(id), await detail(id)]) expect(seen).toMatchObject({ cutlerySets: 3, napkins: true });
    await checkout({ ...order, cutlerySets: 2 }).expect(409); // the same key for something else
    expect(await issues({ cutlerySets: 21 })).toEqual([['cutlerySets', 'At most 20 sets.']]);
    await checkout(body({ cutlerySets: -1 })).expect(400);
    await checkout(body({ cutlerySets: 1.5 })).expect(400);
  });

  it('the driver gets the driver’s note, and only that one', async () => {
    const delivery = { line1: '2 Example Road', city: 'Testville', postcode: 'WA14 1AB', driverNote: 'Ring the bell twice' };
    const id = await place({ lines: [line('no onions')], allergies: 'peanuts', delivery, expectedTotalPence: 1199 });
    expect((await detail(id)).delivery).toMatchObject({ note: 'Ring the bell twice' });
    expect(JSON.stringify(await onScreen(id))).not.toContain('bell');
    await accept(id, { allergiesRead: true }).expect(200);
    await call('post', `/v1/orders/${id}/prep`, kitchen, { lineIds: [(await onScreen(id)).lines[0].id], to: 'ready' }).expect(200);
    expect(JSON.stringify((await call('get', '/v1/driver/orders', driver).expect(200)).body)).not.toContain('bell'); // not taken yet
    const taken = (await call('post', `/v1/driver/orders/${id}/take`, driver).expect(200)).body.data;
    expect(taken.mine[0]).toMatchObject({ note: 'Ring the bell twice' });
    expect(JSON.stringify(taken)).not.toMatch(/onions|peanuts/);
  });

  it('the order page that can be shared shows none of them', async () => {
    const delivery = { line1: '2 Example Road', city: 'Testville', postcode: 'WA14 1AB', driverNote: 'Key under the mat' };
    const order = body({ lines: [line('no onions')], allergies: 'peanuts', delivery, expectedTotalPence: 1199 });
    const placed = (await checkout(order).expect(200)).body.data;
    const page = (await call('get', `${shop()}/orders/${placed.id}`).expect(200)).body.data;
    for (const shown of [placed, page]) expect(JSON.stringify(shown)).not.toMatch(/onions|peanuts|mat"/);
  });

  it('refuses notes that are too long, and an allergy that was announced but not written', async () => {
    const long = (n: number) => 'x'.repeat(n);
    await place({ lines: [line(long(140))], allergies: long(200) });
    expect(await issues({ lines: [line(long(141))] })).toEqual([['lines.0.note', 'Use 140 characters or fewer.']]);
    expect(await issues({ allergies: long(201) })).toEqual([['allergies', 'Use 200 characters or fewer.']]);
    expect(await issues({ allergies: ' \n ' })).toEqual([['allergies', 'Write what the allergy is.']]);
    const delivery = { line1: '2 Example Road', city: 'Testville', postcode: 'WA14 1AB', driverNote: long(201) };
    expect(await issues({ delivery })).toEqual([['delivery.driverNote', 'Use 200 characters or fewer.']]);
  });

  it('the same checkout with other notes isn’t the same order', async () => {
    const order = body({ allergies: 'peanuts' });
    const first = (await checkout(order).expect(200)).body.data.id;
    expect((await checkout(order).expect(200)).body.data.id).toBe(first);
    for (const over of [{ allergies: undefined }, { allergies: 'milk' }, { lines: [line('no onions')] }]) {
      expect((await checkout({ ...order, ...over }).expect(409)).body.error.code).toBe('already_ordered');
    }
  });
});
