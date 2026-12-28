import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { AuditPage } from '../src/audit/audit.schemas.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('activity log (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let boss: TestStaff;
  let cook: TestStaff;
  let admin: string;
  let kitchen: string;
  let adminB: string;

  const list = async (query = '', token = admin): Promise<AuditPage> =>
    (await request(app.getHttpServer()).get(`/v1/audit-events${query}`).set('Authorization', `Bearer ${token}`).expect(200)).body.data;
  const actions = (page: AuditPage) => page.events.map((e) => e.action);
  const log = (action: string, entityType: string, actorUserId: string, entityId: string = randomUUID(), changes = {}, tenantId = a.tenant.id) =>
    prisma.auditEvent.create({ data: { tenantId, actorUserId, action, entityType, entityId, changes } });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'logged', ['Logged Burgers']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    boss = await createStaff(prisma, a.tenant.id, 'admin');
    cook = await createStaff(prisma, a.tenant.id, 'kitchen');
    admin = await signIn(app, boss);
    kitchen = await signIn(app, cook);
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    await prisma.auditEvent.deleteMany({ where: { tenantId: { in: [a.tenant.id, b.tenant.id] } } });
  });
  afterEach(async () => {
    await prisma.auditEvent.deleteMany({ where: { tenantId: { in: [a.tenant.id, b.tenant.id] } } });
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('shows a real change: who, what, and the saved values', async () => {
    const brand = a.brands[0];
    await request(app.getHttpServer()).patch(`/v1/brands/${brand.id}`).set('Authorization', `Bearer ${admin}`).send({ description: 'Smashed' }).expect(200);
    const { events, nextCursor } = await list();
    expect(events).toEqual([
      { id: expect.any(String), at: expect.any(String), by: 'Test admin', action: 'brand.updated', subject: brand.name, changes: { description: 'Smashed' } },
    ]);
    expect(nextCursor).toBeNull();
  });

  it('leaves out kitchen taps and sign-ins unless asked, and filters by area', async () => {
    const all = [
      ['auth.sign_in', 'staff_session', 'sign_ins'],
      ['order.accepted', 'order', 'orders'],
      ['product.updated', 'product', 'menu'],
      ['modifier_group.created', 'modifier_group', 'menu'],
      ['location.special_day_set', 'location', 'locations'],
      ['staff.password_reset', 'staff_user', 'team'],
      ['auth.password_changed', 'staff_user', 'team'],
      ['discount.created', 'discount', 'discounts'],
      ['marketing.updated', 'marketing_rule', 'discounts'],
      ['feedback.handled', 'order_feedback', 'customers'],
    ];
    for (const [action, type] of all) await log(action, type, boss.id);
    const newestFirst = all.map(([action]) => action).toReversed();
    expect(actions(await list('?area=all'))).toEqual(newestFirst);
    expect(actions(await list())).toEqual(newestFirst.slice(0, -2));
    for (const area of new Set(all.map((x) => x[2]))) {
      expect(actions(await list(`?area=${area}`)).toSorted()).toEqual(all.filter((x) => x[2] === area).map((x) => x[0]).toSorted());
    }
  });

  it('filters by person and turns pages without gaps', async () => {
    for (let i = 0; i < 5; i++) await log('category.updated', 'category', i === 2 ? cook.id : boss.id, undefined, { i });
    const seen: unknown[] = [];
    let cursor: string | null = null;
    do {
      const page: AuditPage = await list(`?limit=2&actorId=${boss.id}${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...page.events.map((e) => (e.changes as { i: number }).i));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual([4, 3, 1, 0]);
    expect((await list(`?actorId=${cook.id}`)).events.map((e) => e.by)).toEqual(['Test kitchen']);
  });

  it('names records it can find, only in its own shop', async () => {
    const order = randomUUID();
    await log('order.accepted', 'order', boss.id, order);
    await log('location.updated', 'location', boss.id, a.location.id);
    await log('brand.updated', 'brand', boss.id, b.brands[0].id); // can't really happen
    await log('something.new', 'unheard_of', boss.id);
    const { events } = await list('?area=all');
    expect(events.map((e) => e.subject === null)).toEqual([true, true, false, false]);
    expect(events[2].subject).toBe(a.location.name);
  });

  it('401 signed out, 403 for kitchen staff, nothing from another tenant, 400 for odd filters; nobody can write', async () => {
    const server = request(app.getHttpServer());
    const event = await log('brand.updated', 'brand', boss.id);
    await server.get('/v1/audit-events').expect(401);
    await server.get('/v1/audit-events').set('Authorization', `Bearer ${kitchen}`).expect(403);
    expect((await list(`?area=all&actorId=${boss.id}`, adminB)).events).toEqual([]);
    for (const bad of ['area=secrets', 'actorId=1', 'cursor=x', 'limit=101']) {
      await server.get(`/v1/audit-events?${bad}`).set('Authorization', `Bearer ${admin}`).expect(400);
    }
    for (const method of ['put', 'patch', 'delete'] as const) {
      await server[method](`/v1/audit-events/${event.id}`).set('Authorization', `Bearer ${admin}`).send({}).expect(404);
    }
  });
});
