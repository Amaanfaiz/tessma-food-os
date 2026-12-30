import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Group = { kind: string; count: number; items: { id: string }[] };
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

describe('needs attention (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let south: string; // a's second kitchen
  const token: Record<string, string> = {};

  const call = (method: 'get' | 'post', path: string, as?: string, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (as) req.set('Authorization', `Bearer ${token[as]}`);
    return body ? req.send(body) : req;
  };
  const list = async (as: string): Promise<Group[]> => (await call('get', '/v1/attention', as).expect(200)).body.data;
  /** The kinds an order or enquiry is listed under. */
  const kinds = async (id: string, as = 'admin') => (await list(as)).filter((g) => g.items.some((i) => i.id === id)).map((g) => g.kind);

  const order = async (over: object, { tenant, location } = a, paid = true) => {
    const { id } = await prisma.order.create({
      data: {
        tenantId: tenant.id, locationId: location.id, customerName: 'Test Customer', customerPhone: '07700 900123', collectionAt: ago(1), createdAt: ago(60),
        subtotalPence: 2000, vatPence: 333, totalPence: 2000, idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64), ...over,
      },
      select: { id: true },
    });
    if (paid) await prisma.payment.create({ data: { tenantId: tenant.id, orderId: id, provider: 'simulated', providerReference: id, status: 'succeeded', amountPence: 2000 } });
    return id;
  };
  const delivery = (minutesLate: number) => ({
    fulfilment: 'delivery', deliverFrom: ago(minutesLate + 15), deliverUntil: ago(minutesLate), collectionAt: ago(minutesLate + 30),
    deliveryLine1: '2 Example Road', deliveryCity: 'Testville', deliveryPostcode: 'WA14 1AB', deliveryVatRateBps: 2000,
  });
  const enquiry = async (tenant = a) =>
    (
      await prisma.cateringEnquiry.create({
        data: {
          tenantId: tenant.tenant.id, eventType: 'office_lunch', eventDate: new Date('2030-06-01'), guests: 40, venue: 'Example House',
          customerName: 'Casey Example', customerPhone: '07700 900123', customerEmail: 'casey@example.com', idempotencyKey: randomUUID(),
        },
        select: { id: true },
      })
    ).id;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'attn', ['Attention Rice']);
    b = await createTenant(prisma, 'attnother', ['Other Rice']);
    const { id: _id, createdAt: _createdAt, ...copy } = a.location;
    south = (await prisma.location.create({ data: { ...copy, slug: 'south', name: 'South Kitchen' } })).id;
    token.admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    token.kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', [a.location.id]));
    token.driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver', [a.location.id]));
    token.adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('nothing to do is an empty list; sign-in needed, and drivers have their own page', async () => {
    expect(await list('admin')).toEqual([]);
    await call('get', '/v1/attention').expect(401);
    await call('get', '/v1/attention', 'driver').expect(403);
  });

  it('names a kitchen that takes no online orders, to its own staff', async () => {
    const set = (id: string, data: object) => prisma.location.update({ where: { id }, data });
    await set(south, { ordersOff: true });
    await set(a.location.id, { ordersOff: true, ordersOffUntil: ago(1) }); // that pause is over
    expect(await list('admin')).toEqual([{ kind: 'orders_off', count: 1, items: [{ id: south, name: 'South Kitchen', timeZone: 'Europe/London', until: null }] }]);
    expect(await list('kitchen')).toEqual([]);
    expect(await list('adminB')).toEqual([]);
    for (const id of [south, a.location.id]) await set(id, { ordersOff: false, ordersOffUntil: null });
  });

  it('an order nobody accepted leaves the list once it is accepted, and comes back when it is late', async () => {
    const id = await order({ status: 'placed', collectionAt: ago(-5) });
    expect((await list('kitchen'))[0]).toEqual({
      kind: 'not_accepted',
      count: 1,
      items: [{ id, reference: id.slice(-6).toUpperCase(), locationId: a.location.id, locationName: a.location.name, timeZone: 'Europe/London', dueAt: expect.any(String), totalPence: 2000, deliveryProblem: null }],
    });
    await call('post', `/v1/orders/${id}/accept`, 'kitchen').expect(200);
    expect(await kinds(id)).toEqual([]);
    await prisma.order.update({ where: { id }, data: { collectionAt: ago(1) } });
    expect(await kinds(id)).toEqual(['late']);
  });

  it('late deliveries, orders brought back and refunds that failed, each once', async () => {
    const out = await order({ status: 'out_for_delivery', ...delivery(3) });
    const back = await order({ status: 'ready', deliveryProblem: 'nobody_home', ...delivery(3) });
    const owed = await order({ status: 'cancelled', cancelReason: 'sold_out' });
    const declined = await order({ status: 'cancelled' }, a, false);
    expect(await Promise.all([out, back, owed, declined].map((id) => kinds(id)))).toEqual([['late_delivery'], ['brought_back'], ['refund'], []]);
    await call('post', `/v1/orders/${owed}/cancel`, 'kitchen', { reason: 'sold_out' }).expect(200); // tries the refund again
    expect(await kinds(owed)).toEqual([]);
  });

  it('kitchen staff only see their own kitchens, and nothing about ratings or catering', async () => {
    const there = await order({ status: 'accepted', locationId: south });
    const here = await order({ status: 'accepted' });
    await prisma.orderFeedback.create({ data: { tenantId: a.tenant.id, orderId: await order({ status: 'completed' }), rating: 1 } });
    await enquiry();
    expect([await kinds(there), await kinds(there, 'kitchen'), await kinds(here, 'kitchen')]).toEqual([['late'], [], ['late']]);
    const seen = (await list('kitchen')).map((g) => g.kind);
    expect(seen).not.toContain('low_rating');
    expect(seen).not.toContain('new_enquiry');
  });

  it('a low rating stays until it is dealt with; a good one never shows', async () => {
    const orders = [await order({ status: 'completed' }), await order({ status: 'completed' })];
    const [bad] = await Promise.all([2, 5].map((rating, i) => prisma.orderFeedback.create({ data: { tenantId: a.tenant.id, orderId: orders[i], rating } })));
    expect([await kinds(orders[0]), await kinds(orders[1])]).toEqual([['low_rating'], []]);
    await call('post', `/v1/feedback/${bad.id}/handled`, 'admin', { note: 'Called them' }).expect(200);
    expect(await kinds(orders[0])).toEqual([]);
  });

  it('an enquiry is new, then quiet, and back when the customer answers the quote', async () => {
    const id = await enquiry();
    expect(await kinds(id)).toEqual(['new_enquiry']);
    const packageId = (await prisma.cateringItem.create({ data: { tenantId: a.tenant.id, kind: 'package', name: randomUUID(), pricePence: 1000, minGuests: 1 } })).id;
    const quote = { guests: 40, packageId, extraIds: [], message: '', version: 1, expectedTotalPence: 40_000 };
    const { quotes } = (await call('post', `/v1/catering-enquiries/${id}/quotes`, 'admin', quote).expect(201)).body.data;
    expect(await kinds(id)).toEqual([]);
    await call('post', `/v1/storefront/${a.tenant.slug}/catering-quotes/${quotes[0].token}/answer`, undefined, { answer: 'accepted' }).expect(200);
    const group = (await list('admin')).find((g) => g.kind === 'quote_answered');
    expect(group?.items).toEqual([
      { id, reference: id.slice(-6).toUpperCase(), eventType: 'office_lunch', eventDate: '2030-06-01', guests: 40, answer: { answer: 'accepted', version: 1, totalPence: 40_000 } },
    ]);
    expect(JSON.stringify(group)).not.toMatch(/Casey|900123/);
    await call('post', `/v1/catering-enquiries/${id}/updates`, 'admin', { status: 'won', note: 'Phoned them' }).expect(200);
    expect(await kinds(id)).toEqual([]);
  });

  it('counts all of them but lists five, the oldest first', async () => {
    const before = (await list('admin')).find((g) => g.kind === 'late')?.count ?? 0;
    const oldest = await order({ status: 'preparing', collectionAt: ago(500) });
    for (let i = 0; i < 6; i++) await order({ status: 'preparing', collectionAt: ago(10 + i) });
    const late = (await list('admin')).find((g) => g.kind === 'late');
    expect([late?.count, late?.items.length, late?.items[0].id]).toEqual([before + 7, 5, oldest]);
  });

  it('another business sees none of it', async () => {
    expect(await list('adminB')).toEqual([]);
  });
});
