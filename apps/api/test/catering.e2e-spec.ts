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

describe('catering enquiries (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;

  const form = (over: object = {}) => ({
    idempotencyKey: randomUUID(),
    eventType: 'wedding',
    eventDate: '2026-08-01',
    guests: 80,
    venue: 'Village hall, Testville',
    budgetPence: 120_000,
    dietaryNeeds: '6 vegan, 1 nut allergy',
    message: 'Food at 3 pm.',
    name: 'Test Customer',
    phone: '07700 900123',
    email: 'Customer@Example.test',
    ...over,
  });
  const send = (body: object, t = a) => request(app.getHttpServer()).post(`/v1/storefront/${t.tenant.slug}/catering-enquiries`).send(body);
  const call = (token: string | null, method: 'get' | 'post', path = '', body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1/catering-enquiries${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const issues = async (body: object) =>
    Object.fromEntries((await send(body).expect(400)).body.error.details.map((d: { path: string; message: string }) => [d.path, d.message]));
  const newest = async (t = a) => (await prisma.cateringEnquiry.findFirstOrThrow({ where: { tenantId: t.tenant.id }, orderBy: { id: 'desc' } })).id;
  const create = async (over: object = {}, t = a) => {
    await send(form(over), t).expect(200);
    return newest(t);
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'cater', ['Cater Burgers']);
    b = await createTenant(prisma, 'caterother', ['Cater Other']);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(new Date('2026-07-14T23:30:00Z')); // already the 15th in London
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('a customer sends one without signing in, and gets only a reference back', async () => {
    const res = await send(form()).expect(200);
    expect(res.body.data).toEqual({ reference: expect.stringMatching(/^[0-9A-F]{6}$/) });
    const detail = (await call(admin, 'get', `/${await newest()}`).expect(200)).body.data;
    expect(detail).toMatchObject({
      reference: res.body.data.reference,
      status: 'new',
      eventType: 'wedding',
      eventDate: '2026-08-01',
      guests: 80,
      venue: 'Village hall, Testville',
      budgetPence: 120_000,
      dietaryNeeds: '6 vegan, 1 nut allergy',
      message: 'Food at 3 pm.',
      customerName: 'Test Customer',
      customerPhone: '07700900123',
      customerEmail: 'customer@example.test',
      history: [],
    });
  });

  it('sent many times with one key it is one enquiry; the key is separate per shop', async () => {
    const body = form();
    const all = await Promise.all(Array.from({ length: 6 }, () => send(body)));
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect(new Set(all.map((r) => r.body.data.reference)).size).toBe(1);
    expect(await prisma.cateringEnquiry.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(1);
    await send(body, b).expect(200);
    expect(await prisma.cateringEnquiry.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(2);
  });

  it('says what is wrong with each field, and needs only the necessary ones', async () => {
    const wrong = { eventType: 'picnic', eventDate: '2026-02-30', guests: 0, venue: ' ', budgetPence: -1, message: 'x'.repeat(1001), name: '', phone: '123', email: 'nope' };
    expect(Object.keys(await issues(form(wrong))).sort()).toEqual(Object.keys(wrong).sort());
    expect(Object.keys(await issues(form({ tenantId: b.tenant.id, status: 'won' })))).toHaveLength(1); // unknown fields are refused
    const { budgetPence: _b, dietaryNeeds: _d, message: _m, ...needed } = form();
    await send(needed).expect(200);
    await request(app.getHttpServer()).post('/v1/storefront/no-such-shop/catering-enquiries').send(form()).expect(404);
  });

  it('the date must be still to come, by the kitchen’s clock', async () => {
    expect(await issues(form({ eventDate: '2026-07-14' }))).toEqual({ eventDate: 'Choose a date that is still to come.' });
    expect(await issues(form({ eventDate: '2036-08-01' }))).toEqual({ eventDate: 'Check the year.' });
    await send(form({ eventDate: '2026-07-15' })).expect(200);
  });

  it('only admins read and update them, and only their own (AC-07)', async () => {
    const id = await create();
    const body = { status: 'contacted', note: '' };
    for (const [token, status] of [[null, 401], [kitchen, 403]] as const) {
      await call(token, 'get').expect(status);
      await call(token, 'get', `/${id}`).expect(status);
      await call(token, 'post', `/${id}/updates`, body).expect(status);
    }
    await call(adminB, 'get', `/${id}`).expect(404);
    await call(adminB, 'post', `/${id}/updates`, body).expect(404);
    const others = (await call(adminB, 'get').expect(200)).body.data.enquiries;
    expect(others.map((e: { id: string }) => e.id)).not.toContain(id);
    expect((await prisma.cateringEnquiry.findUniqueOrThrow({ where: { id } })).status).toBe('new');
  });

  it('follows one up: status, notes, who did it, and an audit entry without the note', async () => {
    const id = await create();
    const update = (body: object) => call(admin, 'post', `/${id}/updates`, body);
    await update({ status: 'new', note: 'x' }).expect(400);
    await update({ status: 'contacted', note: 'Called, wants a quote.' }).expect(200);
    expect((await update({ status: 'contacted', note: ' ' }).expect(400)).body.error.details[0].path).toBe('note');
    await update({ status: 'contacted', note: 'Sent the menu.' }).expect(200);
    const detail = (await update({ status: 'won' }).expect(200)).body.data;
    expect(detail.status).toBe('won');
    expect(detail.history.map((h: { status: string; note: string; by: string }) => [h.status, h.note, h.by])).toEqual([
      ['contacted', 'Called, wants a quote.', 'Test admin'],
      ['contacted', 'Sent the menu.', 'Test admin'],
      ['won', '', 'Test admin'],
    ]);
    const audited = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: id }, orderBy: { id: 'asc' } });
    expect(audited).toHaveLength(3);
    expect(audited[0].changes).toEqual({ status: 'contacted', noteAdded: true });
  });

  it('two people updating at once both stay in the history', async () => {
    const id = await create();
    const sent = await Promise.all(['one', 'two', 'three'].map((note) => call(admin, 'post', `/${id}/updates`, { status: 'contacted', note })));
    expect(sent.map((r) => r.status)).toEqual([200, 200, 200]);
    const { history } = (await call(admin, 'get', `/${id}`).expect(200)).body.data;
    expect(history.map((h: { note: string }) => h.note).sort()).toEqual(['one', 'three', 'two']);
  });

  it('lists open ones by event date, in pages, and finished ones apart', async () => {
    const late = await create({ eventDate: '2027-05-01' }, b);
    const soon = await create({ eventDate: '2026-07-20' }, b);
    const done = await create({ eventDate: '2026-07-16' }, b);
    await call(adminB, 'post', `/${done}/updates`, { status: 'lost', note: 'Too far away.' }).expect(200);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await call(adminB, 'get', `?limit=1${cursor ? `&cursor=${cursor}` : ''}`).expect(200);
      seen.push(...res.body.data.enquiries.map((e: { id: string }) => e.id));
      cursor = res.body.data.nextCursor;
    } while (cursor);
    expect(seen[0]).toBe(soon);
    expect(seen.at(-1)).toBe(late);
    expect(seen).not.toContain(done);
    const closed = (await call(adminB, 'get', '?view=closed').expect(200)).body.data.enquiries;
    expect(closed.map((e: { id: string }) => e.id)).toEqual([done]);
    await call(adminB, 'get', '?view=all').expect(400);
  });
});
