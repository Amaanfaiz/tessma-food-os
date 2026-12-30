import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { MAX_FAILURES } from '../src/auth/login-throttle.js';
import { hashSessionToken } from '../src/auth/session-token.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z'); // a Tuesday, noon in London
const SLOT = '2026-12-15T13:00:00.000Z';

describe('customer accounts (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let staff: string;
  let productId: string;

  const http = () => request(app.getHttpServer());
  const base = (t: Tenant) => `/v1/storefront/${t.tenant.slug}/account`;
  const bearer = (token: string) => `Bearer ${token}`;
  const person = () => ({ name: 'Test Customer', email: `c-${randomUUID().slice(0, 8)}@example.test`, password: randomBytes(18).toString('base64url') });
  const join = async (t: Tenant = a) => {
    const who = person();
    const { token, customer } = (await http().post(`${base(t)}/sign-up`).send(who).expect(201)).body.data;
    return { ...who, token: token as string, id: customer.id as string };
  };
  const me = (token: string, t: Tenant = a) => http().get(base(t)).set('Authorization', bearer(token));
  const order = (token?: string, over: object = {}) => {
    const req = http()
      .post(`/v1/storefront/${a.tenant.slug}/locations/main/orders`)
      .send({
        idempotencyKey: randomUUID(),
        customer: { name: 'Test Customer', phone: '07700 900123' },
        collectionAt: SLOT,
        lines: [{ productId, optionIds: [], quantity: 2 }],
        expectedTotalPence: 1000,
        paymentToken: 'test_approve',
        ...over,
      });
    return token ? req.set('Authorization', bearer(token)) : req;
  };
  const orders = async (token: string, query = '') => (await http().get(`${base(a)}/orders${query}`).set('Authorization', bearer(token)).expect(200)).body.data;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'accounts', ['Account Rice']);
    b = await createTenant(prisma, 'other', []);
    const tenantId = a.tenant.id;
    staff = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    await http()
      .put(`/v1/locations/${a.location.id}/collection-settings`)
      .set('Authorization', bearer(staff))
      .send({ leadMinutes: 20, slotMinutes: 30, daysAhead: 1, maxOrders: null, busy: null, hours: [{ weekday: 2, opens: '11:00', closes: '14:00' }] })
      .expect(200);
    const brandId = a.brands[0].id;
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Rice' } });
    productId = (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 500, allergens: [] } })).id;
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('signs up, stores no password or token in the clear, and signs in again in any case', async () => {
    const who = person();
    const res = await http().post(`${base(a)}/sign-up`).send({ ...who, email: ` ${who.email.toUpperCase()} ` }).expect(201);
    const { token, expiresAt, customer } = res.body.data;
    expect(customer).toEqual({ id: expect.any(String), name: who.name, email: who.email, phone: null, birthday: null, offers: { email: false, sms: false } });
    expect(new Date(expiresAt).getTime() - Date.now()).toBeGreaterThan(29.9 * 86_400_000);
    const row = await prisma.customer.findUniqueOrThrow({ where: { tenantId_id: { tenantId: a.tenant.id, id: customer.id } }, include: { sessions: true } });
    expect(row.passwordHash).toMatch(/^scrypt\$/);
    expect(row.sessions.map((s) => s.tokenHash)).toEqual([hashSessionToken(token)]);
    expect((await me(token).expect(200)).body.data).toEqual(customer);

    const again = await http().post(`${base(a)}/sign-in`).send({ email: who.email.toUpperCase(), password: who.password }).expect(200);
    expect(again.body.data.token).not.toBe(token);
    expect(JSON.stringify(again.body)).not.toContain('scrypt');
  });

  it('one account per email in a shop; another shop is separate', async () => {
    const who = person();
    await http().post(`${base(a)}/sign-up`).send(who).expect(201);
    const twice = await http().post(`${base(a)}/sign-up`).send({ ...who, email: who.email.toUpperCase() }).expect(409);
    expect(twice.body.error).toMatchObject({ code: 'email_taken', details: [{ path: 'email' }] });
    await http().post(`${base(b)}/sign-in`).send({ email: who.email, password: who.password }).expect(401);
    await http().post(`${base(b)}/sign-up`).send(who).expect(201);
    await http().post('/v1/storefront/no-such-shop/account/sign-up').send(who).expect(404);
  });

  it('checks what is typed', async () => {
    const res = await http().post(`${base(a)}/sign-up`).send({ name: ' ', email: 'nope', password: 'short' }).expect(400);
    expect(res.body.error.details.map((d: { path: string }) => d.path).toSorted()).toEqual(['email', 'name', 'password']);
    await http().post(`${base(a)}/sign-up`).send({ ...person(), tenantId: b.tenant.id }).expect(400);
  });

  it('gives one answer for a wrong password and an unknown email, and stops guessing', async () => {
    const who = await join();
    const attempt = (email: string, password: string) => http().post(`${base(a)}/sign-in`).send({ email, password });
    const wrong = await attempt(who.email, 'wrong password').expect(401);
    const unknown = await attempt('nobody@example.test', 'wrong password').expect(401);
    expect(wrong.body).toEqual(unknown.body);
    for (let i = 1; i < MAX_FAILURES; i++) await attempt(who.email, 'wrong password').expect(401);
    await attempt(who.email, who.password).expect(429);
  });

  it('keeps customers, staff and shops apart', async () => {
    const who = await join();
    await me(staff).expect(401); // a staff token opens no customer account
    for (const path of ['/v1/auth/me', '/v1/orders', '/v1/staff', '/v1/audit-events']) {
      await http().get(path).set('Authorization', bearer(who.token)).expect(401); // nor the reverse
    }
    await me(who.token, b).expect(401);
    await http().post('/v1/auth/sign-in').send({ email: who.email, password: who.password }).expect(401);
    for (const [method, path] of [['get', ''], ['put', ''], ['get', '/orders'], ['post', '/sign-out'], ['post', '/change-password'], ['post', '/delete']] as const) {
      await http()[method](`${base(a)}${path}`).send(method === 'get' ? undefined : {}).expect(401);
    }
  });

  it('an expired session no longer works', async () => {
    const who = await join();
    await prisma.customerSession.updateMany({ where: { customerId: who.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await me(who.token).expect(401);
  });

  it('saves details, clears them again, and refuses impossible birthdays', async () => {
    const { token } = await join();
    const save = (body: object) => http().put(base(a)).set('Authorization', bearer(token)).send(body);
    const saved = await save({ name: 'New Name', phone: '07700 900123', birthday: { day: 29, month: 2 } }).expect(200);
    expect(saved.body.data).toMatchObject({ name: 'New Name', phone: '07700900123', birthday: { day: 29, month: 2 } });
    for (const birthday of [{ day: 31, month: 4 }, { day: 1, month: 13 }, { day: 1 }]) await save({ name: 'X', phone: null, birthday }).expect(400);
    await save({ name: 'X', phone: 'abc', birthday: null }).expect(400);
    await save({ name: 'X', phone: null, birthday: null, email: 'other@example.test' }).expect(400);
    const cleared = await save({ name: 'New Name', phone: null, birthday: null }).expect(200);
    expect(cleared.body.data).toMatchObject({ phone: null, birthday: null });
  });

  it('keeps orders made while signed in, and only those', async () => {
    const who = await join();
    const other = await join();
    const first = (await order(who.token).expect(200)).body.data;
    await order().expect(200); // a guest with the same name and phone
    await order(other.token).expect(200);
    await order(staff).expect(200); // not a customer: a guest order
    await order(who.token, { paymentToken: 'test_decline' }).expect(402);
    const second = (await order(who.token).expect(200)).body.data;

    const all = await orders(who.token);
    expect(all.orders.map((o: { id: string }) => o.id)).toEqual([second.id, first.id]);
    expect(all.orders[1]).toEqual({
      id: first.id,
      reference: first.reference,
      status: 'placed',
      collectionAt: SLOT,
      delivery: null,
      location: { slug: 'main', name: a.location.name, timeZone: 'Europe/London' },
      lines: [{ name: 'Rice bowl', quantity: 2 }],
      totalPence: 1000,
      pointsEarned: 0, // no loyalty here
      pointsUsed: 0,
    });
    const page = await orders(who.token, '?limit=1');
    expect(page.nextCursor).toBe(second.id);
    expect((await orders(who.token, `?limit=1&cursor=${page.nextCursor}`))).toMatchObject({ orders: [{ id: first.id }], nextCursor: null });
  });

  it('changing the password needs the old one and signs out other devices', async () => {
    const who = await join();
    const elsewhere = (await http().post(`${base(a)}/sign-in`).send({ email: who.email, password: who.password }).expect(200)).body.data.token;
    const change = (currentPassword: string, newPassword: string) =>
      http().post(`${base(a)}/change-password`).set('Authorization', bearer(who.token)).send({ currentPassword, newPassword });
    const next = person().password;
    expect((await change('wrong password', next).expect(400)).body.error.details[0].path).toBe('currentPassword');
    await change(who.password, who.password).expect(400);
    await change(who.password, next).expect(204);
    await me(who.token).expect(200);
    await me(elsewhere).expect(401);
    await http().post(`${base(a)}/sign-in`).send({ email: who.email, password: who.password }).expect(401);
    await http().post(`${base(a)}/sign-in`).send({ email: who.email, password: next }).expect(200);
  });

  it('signs out this device only', async () => {
    const who = await join();
    const elsewhere = (await http().post(`${base(a)}/sign-in`).send({ email: who.email, password: who.password }).expect(200)).body.data.token;
    await http().post(`${base(a)}/sign-out`).set('Authorization', bearer(who.token)).expect(204);
    await me(who.token).expect(401);
    await me(elsewhere).expect(200);
  });

  it('deletes the account with the password; its orders stay with the kitchen', async () => {
    const who = await join();
    const placed = (await order(who.token).expect(200)).body.data;
    const remove = (password: string) => http().post(`${base(a)}/delete`).set('Authorization', bearer(who.token)).send({ password });
    await remove('wrong password').expect(400);
    await me(who.token).expect(200);
    await remove(who.password).expect(204);
    await me(who.token).expect(401);
    expect(await prisma.customer.count({ where: { id: who.id } })).toBe(0);
    expect(await prisma.customerSession.count({ where: { customerId: who.id } })).toBe(0);
    expect(await prisma.order.findFirst({ where: { id: placed.id }, select: { customerId: true, status: true } })).toEqual({ customerId: null, status: 'placed' });
    await http().post(`${base(a)}/sign-up`).send({ name: who.name, email: who.email, password: who.password }).expect(201);
  });
});
