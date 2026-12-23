import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { MAX_MESSAGES } from '../src/messages/messages.schemas.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Message = { from: string; text: string };

describe('messages between a customer and their driver (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let ann: TestStaff;
  const token: Record<string, string> = {};

  const call = (method: 'get' | 'post', path: string, as?: string, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (as) req.set('Authorization', `Bearer ${token[as]}`);
    return body ? req.send(body) : req;
  };
  const message = (text: string, key: string = randomUUID()) => ({ text, key });
  const customerSends = (id: string, body: object, tenant = a) => call('post', `/v1/storefront/${tenant.tenant.slug}/orders/${id}/messages`, undefined, body);
  const driverSends = (id: string, body: object, as = 'ann') => call('post', `/v1/driver/orders/${id}/messages`, as, body);
  const act = (id: string, name: string, as = 'ann', body?: object) => call('post', `/v1/driver/orders/${id}/${name}`, as, body);
  const customerSees = async (id: string) => (await call('get', `/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(200)).body.data.driverMessages;
  const driverSees = async (id: string, as = 'ann') =>
    (await call('get', '/v1/driver/orders', as).expect(200)).body.data.mine.find((o: { id: string }) => o.id === id)?.messages;
  const words = (list: Message[]) => list.map((m) => `${m.from}: ${m.text}`);

  const cooked = async (over: object = {}) => {
    const at = new Date();
    const { id } = await prisma.order.create({
      data: {
        tenantId: a.tenant.id, locationId: a.location.id, status: 'ready', fulfilment: 'delivery',
        customerName: 'Test Customer', customerPhone: '07700 900123', collectionAt: at, deliverFrom: at, deliverUntil: at,
        deliveryLine1: '2 Example Road', deliveryCity: 'Testville', deliveryPostcode: 'WA14 1AB', deliveryFeePence: 199, deliveryVatRateBps: 2000,
        subtotalPence: 2000, vatPence: 366, totalPence: 2199, idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64),
        ...over,
      },
      select: { id: true },
    });
    return id;
  };
  const onItsWay = async () => {
    const id = await cooked();
    await act(id, 'take').expect(200);
    return id;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'msg', ['Message Rice']);
    b = await createTenant(prisma, 'msgother', ['Other Rice']);
    ann = await createStaff(prisma, a.tenant.id, 'driver', [a.location.id]);
    token.ann = await signIn(app, ann);
    token.bob = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver', [a.location.id]));
    token.admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    token.kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen', [a.location.id]));
    token.adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    token.driverB = await signIn(app, await createStaff(prisma, b.tenant.id, 'driver'));
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('goes both ways while the driver has the order, and closes when it is delivered', async () => {
    const id = await cooked();
    expect(await customerSees(id)).toBeNull();
    expect((await customerSends(id, message('Hello?')).expect(409)).body.error.message).toBe('You can only write while a driver has your order.');
    await driverSends(id, message('Hello')).expect(409);

    await act(id, 'take').expect(200);
    expect(await customerSees(id)).toEqual([]);
    const sent = (await customerSends(id, message('  The blue\n door ')).expect(200)).body.data;
    expect(sent).toEqual([{ id: expect.any(String), from: 'customer', text: 'The blue door', at: expect.any(String) }]);
    const { mine } = (await driverSends(id, message('I’m outside')).expect(200)).body.data;
    const both = ['customer: The blue door', 'driver: I’m outside'];
    expect(words(mine.find((o: { id: string }) => o.id === id).messages)).toEqual(both);
    expect(words(await customerSees(id))).toEqual(both);
    expect(JSON.stringify(await customerSees(id))).not.toContain(ann.id); // not who the driver is

    await act(id, 'delivered').expect(200);
    expect(await customerSees(id)).toBeNull();
    expect(await driverSees(id)).toBeUndefined();
    await customerSends(id, message('Thanks')).expect(409);
    expect((await driverSends(id, message('Bye')).expect(409)).body.error.message).toBe('This order has been delivered.');
  });

  it('the next driver starts afresh, and the one before can’t read or write any more', async () => {
    const id = await onItsWay();
    await customerSends(id, message('The code is 1234')).expect(200);
    await act(id, 'return', 'ann', { reason: 'nobody_home' }).expect(200);
    expect(await customerSees(id)).toBeNull();
    await act(id, 'take', 'bob').expect(200);
    expect([await driverSees(id, 'bob'), await customerSees(id), await driverSees(id)]).toEqual([[], [], undefined]);
    expect((await driverSends(id, message('Sorry')).expect(409)).body.error.message).toBe('You don’t have this order any more.');
    await driverSends(id, message('Nearly there'), 'bob').expect(200);
    const all = (await call('get', `/v1/orders/${id}/messages`, 'admin').expect(200)).body.data;
    expect(words(all)).toEqual(['customer: The code is 1234', 'driver: Nearly there']);
    expect(all[0].driverName).toBe('Test driver');
  });

  it('nobody to write to when the kitchen sent it out itself, or it was cancelled', async () => {
    const id = await cooked();
    await call('post', `/v1/orders/${id}/send-out`, 'kitchen').expect(200);
    expect(await customerSees(id)).toBeNull();
    await customerSends(id, message('Hello?')).expect(409);
    const cancelled = await onItsWay();
    await customerSends(cancelled, message('Hello')).expect(200);
    await call('post', `/v1/orders/${cancelled}/cancel`, 'kitchen', { reason: 'customer_asked' }).expect(200);
    expect(await customerSees(cancelled)).toBeNull();
    expect((await driverSends(cancelled, message('Hello')).expect(409)).body.error.message).toBe('This order was cancelled.');
  });

  it('a double tap sends one message', async () => {
    const id = await onItsWay();
    const same = message('I’m outside');
    for (const { status } of await Promise.all([driverSends(id, same), driverSends(id, same), driverSends(id, same)])) expect(status).toBe(200);
    expect(await driverSees(id)).toHaveLength(1);
    expect(await prisma.auditEvent.count({ where: { entityId: id, action: 'order.message_sent' } })).toBe(1);
    await driverSends(id, message('Something else', same.key)).expect(409);
    await customerSends(id, same).expect(409); // the driver's key
    const event = await prisma.auditEvent.findFirst({ where: { entityId: id, action: 'order.message_sent' } });
    expect(JSON.stringify(event)).not.toContain('outside');
  });

  it('refuses nothing, too much, and too many', async () => {
    const id = await onItsWay();
    for (const body of [message('   '), message('x'.repeat(301)), message('Hi', 'not-a-key'), { text: 'Hi' }, { ...message('Hi'), from: 'driver' }]) {
      await customerSends(id, body).expect(400);
      await driverSends(id, body).expect(400);
    }
    const { tenantId, driverId } = await prisma.order.findUniqueOrThrow({ where: { id } });
    const row = { tenantId, orderId: id, driverId: driverId!, sender: 'customer' as const, text: 'Hi' };
    await prisma.orderMessage.createMany({ data: Array.from({ length: MAX_MESSAGES }, () => ({ ...row, key: randomUUID() })) });
    expect((await customerSends(id, message('One more')).expect(409)).body.error.message).toBe('That’s the most messages for one delivery.');
    await driverSends(id, message('I still can')).expect(200);
  });

  it('only this business: another shop, driver or admin finds nothing', async () => {
    const id = await onItsWay();
    await customerSends(id, message('Hello'), b).expect(404);
    await driverSends(id, message('Hello'), 'driverB').expect(404);
    await call('get', `/v1/orders/${id}/messages`, 'adminB').expect(404);
    await call('get', `/v1/orders/${id}/messages`, 'kitchen').expect(403);
    await call('get', `/v1/orders/${id}/messages`, 'ann').expect(403);
    await call('get', `/v1/orders/${id}/messages`).expect(401);
    for (const as of ['admin', 'kitchen']) await driverSends(id, message('Hello'), as).expect(403);
    await call('post', `/v1/driver/orders/${id}/messages`, undefined, message('Hello')).expect(401);
    expect(await driverSees(id)).toEqual([]);
  });
});
