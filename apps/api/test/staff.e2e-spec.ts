import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

// Hashing a password is slow on purpose, and some of these tests do it ten times.
describe('staff accounts and kitchen access (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let boss: TestStaff;
  let admin: string;
  let adminB: string;
  let kitchen: string;
  let north: string; // a's first kitchen
  let south: string; // a's second one

  const call = (method: 'get' | 'post' | 'put', token: string | null, path: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/v1${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const person = (over: object = {}) => ({
    name: 'Sam Example',
    email: `sam-${randomUUID().slice(0, 8)}@example.test`,
    role: 'kitchen',
    locationIds: [north],
    ...over,
  });
  /** Creates an account through the API and signs in with its temporary password. */
  const hire = async (over: object = {}) => {
    const { staff, temporaryPassword } = (await call('post', admin, '/staff', person(over)).expect(201)).body.data;
    const token = await signIn(app, { id: staff.id, email: staff.email, password: temporaryPassword });
    return { staff, temporaryPassword, token };
  };
  const ownPassword = () => `own-${randomUUID()}`;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'team', ['Team Burgers']);
    b = await createTenant(prisma, 'rival', []);
    north = a.location.id;
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    boss = await createStaff(prisma, a.tenant.id, 'admin');
    admin = await signIn(app, boss);
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', [north]));
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('only admins may see or change accounts, and only their own business (AC-07)', async () => {
    const { id } = boss;
    const update = { name: 'X', role: 'admin', isActive: true, locationIds: [] };
    const routes: ['get' | 'post' | 'put', string, object?][] = [
      ['get', '/staff'],
      ['get', `/staff/${id}`],
      ['post', '/staff', person()],
      ['put', `/staff/${id}`, update],
      ['post', `/staff/${id}/reset-password`],
    ];
    for (const [method, path, body] of routes) {
      await call(method, null, path, body).expect(401);
      await call(method, kitchen, path, body).expect(403);
    }
    await call('get', adminB, `/staff/${id}`).expect(404);
    await call('put', adminB, `/staff/${id}`, update).expect(404);
    await call('post', adminB, `/staff/${id}/reset-password`).expect(404);
    await call('post', adminB, '/staff', person({ locationIds: [north] })).expect(404); // another business's kitchen
    const listed = (await call('get', adminB, '/staff').expect(200)).body.data;
    expect(listed.map((s: { id: string }) => s.id)).not.toContain(id);
    await call('get', admin, '/staff').expect(200); // the reset above didn't touch this session
  });

  it('a new account gets a temporary password, and works only once its owner has chosen their own', async () => {
    const mark = randomUUID().slice(0, 8);
    const { staff, temporaryPassword, token } = await hire({ email: `New.Person-${mark}@Example.test` });
    expect(staff).toEqual({
      id: staff.id,
      canChange: true,
      name: 'Sam Example',
      email: `new.person-${mark}@example.test`,
      role: 'kitchen',
      isActive: true,
      mustChangePassword: true,
      locationIds: [north],
      brand: null,
    });
    expect(temporaryPassword).toMatch(/^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);

    const blocked = await call('get', token, `/locations/${north}/kitchen-board`).expect(403);
    expect(blocked.body.error.code).toBe('password_change_required');
    expect((await call('get', token, '/auth/me').expect(200)).body.data.user.mustChangePassword).toBe(true);

    const elsewhere = await signIn(app, { id: staff.id, email: staff.email, password: temporaryPassword });
    const change = (currentPassword: string, newPassword: string) => call('post', token, '/auth/change-password', { currentPassword, newPassword });
    const field = async (current: string, next: string) => (await change(current, next).expect(400)).body.error.details[0].path;
    expect(await field('not-the-password', ownPassword())).toBe('currentPassword');
    expect(await field(temporaryPassword, 'short')).toBe('newPassword');
    expect(await field(temporaryPassword, temporaryPassword)).toBe('newPassword');

    const mine = ownPassword();
    await change(temporaryPassword, mine).expect(204);
    await call('get', token, `/locations/${north}/kitchen-board`).expect(200);
    await call('get', elsewhere, '/auth/me').expect(401); // signed out everywhere else
    await call('post', null, '/auth/sign-in', { email: staff.email, password: temporaryPassword }).expect(401);
    await signIn(app, { id: staff.id, email: staff.email, password: mine });

    // No password, and no name or email, in the log.
    const log = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityId: staff.id }, orderBy: { id: 'asc' } });
    expect(log.map((e) => e.action)).toEqual(['staff.created', 'auth.password_changed']);
    expect(JSON.stringify(log)).not.toMatch(new RegExp(`${temporaryPassword}|${mine}|scrypt|Sam|example`));
  });

  it('wrong current passwords are limited, like sign-in', async () => {
    const { token } = await hire();
    const attempt = () => call('post', token, '/auth/change-password', { currentPassword: 'wrong', newPassword: ownPassword() });
    for (let i = 0; i < 5; i++) await attempt().expect(400);
    await attempt().expect(429);
  });

  it('refuses an email in use, a kitchen role without a kitchen, and bad fields', async () => {
    const taken = await call('post', admin, '/staff', person({ email: boss.email.toUpperCase() })).expect(409);
    expect(taken.body.error).toEqual({ code: 'conflict', message: 'This email already has an account.' });
    const cases: [object, string][] = [
      [{ locationIds: [] }, 'locationIds'],
      [{ locationIds: [north, north] }, 'locationIds'],
      [{ role: 'owner' }, 'role'],
      [{ name: ' ' }, 'name'],
      [{ email: 'nope' }, 'email'],
    ];
    for (const [over, path] of cases) {
      const res = await call('post', admin, '/staff', person(over)).expect(400);
      expect(res.body.error.details[0].path).toBe(path);
    }
  });

  it('kitchen staff only reach their own kitchens and their orders', async () => {
    const paths = ['', '/kitchen-board', '/stations', '/collection-settings', '/special-days'];
    for (const path of paths) {
      await call('get', kitchen, `/locations/${north}${path}`).expect(200);
      await call('get', kitchen, `/locations/${south}${path}`).expect(404);
      await call('get', admin, `/locations/${south}${path}`).expect(200);
    }
    const names = async (token: string) => (await call('get', token, '/locations').expect(200)).body.data.map((l: { id: string }) => l.id).sort();
    expect(await names(kitchen)).toEqual([north]);
    expect(await names(admin)).toEqual([north, south].sort());

    const place = (locationId: string) =>
      prisma.order.create({
        data: {
          tenantId: a.tenant.id,
          locationId,
          status: 'placed',
          customerName: 'Test Customer',
          customerPhone: '07700900123',
          collectionAt: new Date('2026-12-15T13:00:00Z'),
          subtotalPence: 0,
          vatPence: 0,
          totalPence: 0,
          idempotencyKey: randomUUID(),
          requestHash: '0'.repeat(64),
        },
      });
    const mine = await place(north);
    const theirs = await place(south);
    const listed = async (token: string, query = '') =>
      (await call('get', token, `/orders?view=open${query}`).expect(200)).body.data.orders.map((o: { id: string }) => o.id).sort();
    expect(await listed(kitchen)).toEqual([mine.id]);
    expect(await listed(kitchen, `&locationId=${south}`)).toEqual([]);
    expect(await listed(admin)).toEqual([mine.id, theirs.id].sort());
    expect(await listed(admin, `&locationId=${south}`)).toEqual([theirs.id]);

    await call('get', kitchen, `/orders/${theirs.id}`).expect(404);
    for (const [step, body] of [
      ['accept', {}],
      ['complete', {}],
      ['prep', { lineIds: [randomUUID()], to: 'ready' }],
      ['undo', { step: 'accept' }],
    ] as const) {
      await call('post', kitchen, `/orders/${theirs.id}/${step}`, body).expect(404);
    }
    expect((await prisma.order.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe('placed');
    await call('get', kitchen, `/orders/${mine.id}`).expect(200);
    await call('post', kitchen, `/orders/${mine.id}/accept`).expect(200);
  });

  it('changes to kitchens, role and access work at once, on a session that is already open', async () => {
    const { staff, temporaryPassword, token } = await hire();
    await call('post', token, '/auth/change-password', { currentPassword: temporaryPassword, newPassword: ownPassword() }).expect(204);
    const save = (over: object) =>
      call('put', admin, `/staff/${staff.id}`, { name: 'Sam', role: 'kitchen', isActive: true, locationIds: [north], ...over });

    const moved = await save({ locationIds: [south] }).expect(200);
    expect(moved.body.data).toMatchObject({ name: 'Sam', locationIds: [south] });
    await call('get', token, `/locations/${north}`).expect(404);
    await call('get', token, `/locations/${south}`).expect(200);

    await save({ role: 'admin', locationIds: [north] }).expect(200);
    expect((await call('get', token, `/staff/${staff.id}`).expect(200)).body.data.locationIds).toEqual([]); // admins see all
    await save({}).expect(200);
    await call('get', token, '/staff').expect(403);

    await save({ isActive: false }).expect(200);
    await call('get', token, '/auth/me').expect(401);
    await save({ isActive: true }).expect(200);
    await call('get', token, '/auth/me').expect(401); // the old session stays gone
  });

  it('a reset signs the person out and gives a new temporary password', async () => {
    const { staff, token } = await hire();
    const res = await call('post', admin, `/staff/${staff.id}/reset-password`).expect(200);
    await call('get', token, '/auth/me').expect(401);
    const again = await signIn(app, { id: staff.id, email: staff.email, password: res.body.data.temporaryPassword });
    await call('get', again, '/locations').expect(403);
  });

  it('a business always keeps an admin', async () => {
    const self = (over: object) => call('put', admin, `/staff/${boss.id}`, { name: 'Boss', role: 'admin', isActive: true, locationIds: [], ...over });
    await self({ isActive: false }).expect(409);
    await self({ role: 'kitchen', locationIds: [north] }).expect(409);
    await call('post', admin, `/staff/${boss.id}/reset-password`).expect(409);
    await self({}).expect(200);

    // Two admins switching each other off at the same moment: only one can win.
    const one = await createStaff(prisma, b.tenant.id, 'admin');
    const two = await createStaff(prisma, b.tenant.id, 'admin');
    const tokens = [await signIn(app, one), await signIn(app, two)];
    const off = { name: 'Off', role: 'admin', isActive: false, locationIds: [] };
    const results = await Promise.all([call('put', tokens[0], `/staff/${two.id}`, off), call('put', tokens[1], `/staff/${one.id}`, off)]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await prisma.staffUser.count({ where: { id: { in: [one.id, two.id] }, isActive: true } })).toBe(1);
  });
});
