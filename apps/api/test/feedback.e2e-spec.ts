import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { FeedbackPage } from '../src/feedback/feedback.schemas.js';
import type { OrderStatus } from '../src/generated/prisma/enums.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('customer feedback (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;

  const server = () => request(app.getHttpServer());
  const makeOrder = async (status: OrderStatus = 'completed', t = a) =>
    (
      await prisma.order.create({
        data: {
          tenantId: t.tenant.id, locationId: t.location.id, status, customerName: 'Test Customer', customerPhone: '07700900123',
          collectionAt: new Date(), subtotalPence: 100, vatPence: 0, totalPence: 100, idempotencyKey: randomUUID(), requestHash: '0'.repeat(64),
        },
      })
    ).id;
  const send = (orderId: string, body: object, t = a) => server().post(`/v1/storefront/${t.tenant.slug}/orders/${orderId}/feedback`).send(body);
  const list = async (query = '', token = admin): Promise<FeedbackPage> =>
    (await server().get(`/v1/feedback${query}`).set('Authorization', `Bearer ${token}`).expect(200)).body.data;
  const handle = (id: string, token: string | null, body: object = {}) => {
    const req = server().post(`/v1/feedback/${id}/handled`).send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const rated = async (rating: number, comment = '') => {
    const orderId = await makeOrder();
    await send(orderId, { rating, comment }).expect(200);
    return (await prisma.orderFeedback.findFirstOrThrow({ where: { orderId } })).id;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'rated', ['Rated Burgers']);
    b = await createTenant(prisma, 'other', ['Other Rice']);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });
  beforeEach(async () => {
    await prisma.orderFeedback.deleteMany({ where: { tenantId: a.tenant.id } });
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('a collected order can be rated once; sending the same again is fine', async () => {
    const id = await makeOrder();
    const seen = async () => (await server().get(`/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(200)).body.data;
    expect((await seen()).feedbackSent).toBe(false);
    const both = await Promise.all([1, 2].map(() => send(id, { rating: 2, comment: ' Cold rice ' })));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both[0].body.data).toEqual({ sent: true });
    expect((await send(id, { rating: 5 }).expect(409)).body.error.message).toBe('This order has already been rated.');
    expect(await prisma.orderFeedback.findMany({ where: { orderId: id }, select: { rating: true, comment: true } })).toEqual([{ rating: 2, comment: 'Cold rice' }]);
    const after = await seen();
    expect(after.feedbackSent).toBe(true);
    expect(JSON.stringify(after)).not.toContain('Cold rice'); // the link may be shared
  });

  it.each(['pending_payment', 'placed', 'ready', 'cancelled'] as const)('an order that is %s can’t be rated', async (status) => {
    const id = await makeOrder(status);
    await send(id, { rating: 5 }).expect(409);
    expect(await prisma.orderFeedback.count({ where: { orderId: id } })).toBe(0);
  });

  it('refuses other values, unknown orders and another shop’s orders', async () => {
    const id = await makeOrder();
    for (const bad of [{}, { rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, { rating: 5, comment: 'x'.repeat(1001) }, { rating: 5, handledNote: 'x' }]) {
      await send(id, bad).expect(400);
    }
    await send(randomUUID(), { rating: 5 }).expect(404);
    await send(id, { rating: 5 }, b).expect(404);
    expect(await prisma.orderFeedback.count({ where: { orderId: id } })).toBe(0);
  });

  it('admins see low ratings first to follow up, and everything on request', async () => {
    expect((await list()).summary).toEqual({ count: 0, average: null, attention: 0 });
    for (const rating of [1, 5, 3, 4]) await rated(rating, `Rated ${rating}`);
    const low = await list();
    expect(low.summary).toEqual({ count: 4, average: 3.25, attention: 2 });
    expect(low.feedback.map((f) => f.rating)).toEqual([3, 1]);
    expect(low.feedback[0]).toMatchObject({ comment: 'Rated 3', handled: null, order: { locationName: a.location.name } });
    const first = await list('?view=all&limit=3');
    const second = await list(`?view=all&limit=3&cursor=${first.nextCursor}`);
    expect([...first.feedback, ...second.feedback].map((f) => f.rating)).toEqual([4, 3, 5, 1]);
    expect(second.nextCursor).toBeNull();
  });

  it('is dealt with once, by the first of two admins, and audited without the note', async () => {
    const id = await rated(1, 'Wrong order');
    const both = await Promise.all(['Called them', 'Me too'].map((note) => handle(id, admin, { note })));
    expect(both.map((r) => r.status).toSorted((x, y) => x - y)).toEqual([200, 409]);
    const winner = both.find((r) => r.status === 200)!.body.data;
    expect((await list('?view=all')).feedback[0].handled).toEqual(winner.handled);
    expect(both.find((r) => r.status === 409)!.body.error.message).toBe('Test admin has already dealt with this.');
    expect((await list()).feedback).toEqual([]);
    const events = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, action: 'feedback.handled' } });
    expect(events.map((e) => e.changes)).toEqual([{ noteAdded: true }]);
  });

  it('401 signed out, 403 for kitchen staff, 404 and nothing to see for another tenant', async () => {
    const id = await rated(1);
    await server().get('/v1/feedback').expect(401);
    await server().get('/v1/feedback').set('Authorization', `Bearer ${kitchen}`).expect(403);
    await handle(id, null).expect(401);
    await handle(id, kitchen).expect(403);
    await handle(id, adminB).expect(404);
    expect(await list('?view=all', adminB)).toMatchObject({ feedback: [], summary: { count: 0 } });
    expect((await list()).feedback.map((f) => f.id)).toEqual([id]);
  });
});
