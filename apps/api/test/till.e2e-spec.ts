import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Clock } from '../src/common/clock.js';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NOW = new Date('2026-12-15T12:00:00Z');

describe('till (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let south: string;
  let admin: string;
  let kitchen: string;
  let southKitchen: string;
  let driver: string;
  let adminB: string;
  let rice: string;
  let burger: string;
  let large: string;

  const call = (method: 'get' | 'post', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const till = (locationId = a.location.id) => `/v1/locations/${locationId}/till`;
  /** One rice (£10.00) and two large burgers (2 × £7.50). */
  const order = (over: object = {}) => ({
    idempotencyKey: randomUUID(),
    kind: 'takeaway',
    lines: [
      { productId: rice, optionIds: [], quantity: 1 },
      { productId: burger, optionIds: [large], quantity: 2 },
    ],
    expectedTotalPence: 2500,
    payment: 'cash',
    ...over,
  });
  const phone = (over: object = {}) => order({ kind: 'phone', name: 'Test Customer', phone: '07700 900123', payment: 'later', ...over });
  const place = (body: object, token: string | null = kitchen, locationId?: string) => call('post', `${till(locationId)}/orders`, token, body);
  const placed = async (body: object = order()) => (await place(body).expect(200)).body.data.id as string;
  const step = (id: string, name: string, body?: object, token = kitchen) => call('post', `/v1/orders/${id}/${name}`, token, body);
  const detail = async (id: string) => (await call('get', `/v1/orders/${id}`, kitchen).expect(200)).body.data;
  const board = async () => (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, kitchen).expect(200)).body.data.orders;
  const onScreen = async (id: string) => (await board()).find((o: { id: string }) => o.id === id);
  const sales = async () => {
    await prisma.order.updateMany({ where: { tenantId: a.tenant.id }, data: { createdAt: NOW } }); // the database's own clock isn't mocked
    return (await call('get', '/v1/reports/sales?days=1', admin).expect(200)).body.data.totals;
  };
  const issues = async (body: object) => (await place(body).expect(400)).body.error.details.map((d: { path: string; message: string }) => [d.path, d.message]);
  const cook = async (id: string) => {
    await step(id, 'accept').expect(200);
    await step(id, 'prep', { lineIds: (await onScreen(id)).lines.map((l: { id: string }) => l.id), to: 'ready' }).expect(200);
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'till', ['Till Rice', 'Till Burgers', 'Till Off']);
    b = await createTenant(prisma, 'tillother', ['Other']);
    const tenantId = a.tenant.id;
    south = (await prisma.location.create({ data: { tenantId, companyId: a.location.companyId, slug: 'south', name: 'South', timeZone: 'Europe/London', addressLine1: '1 Test Street', city: 'Testville', postcode: 'ZZ1 1ZZ' } })).id;
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen', [a.location.id]));
    southKitchen = await signIn(app, await createStaff(prisma, tenantId, 'kitchen', [south]));
    driver = await signIn(app, await createStaff(prisma, tenantId, 'driver', [a.location.id]));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const dish = async (i: number, name: string, pricePence: number) => {
      const brandId = a.brands[i].id;
      const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Food' } });
      return (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name, pricePence, allergens: [] } })).id;
    };
    rice = await dish(0, 'Rice bowl', 1000);
    burger = await dish(1, 'Burger', 600);
    await dish(2, 'Hidden', 100);
    await prisma.brand.update({ where: { id: a.brands[2].id }, data: { isActive: false } });
    const group = await prisma.modifierGroup.create({ data: { tenantId, brandId: a.brands[1].id, name: 'Size', minSelect: 1, maxSelect: 1 } });
    large = (await prisma.modifier.create({ data: { tenantId, groupId: group.id, name: 'Large', priceDeltaPence: 150 } })).id;
    await prisma.productModifierGroup.create({ data: { tenantId, productId: burger, groupId: group.id } });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('shows every active brand’s menu in one answer', async () => {
    const { location, menus } = (await call('get', `${till()}/menu`, kitchen).expect(200)).body.data;
    expect(location).toMatchObject({ id: a.location.id });
    expect(menus.map((m: { brand: { name: string } }) => m.brand.name)).toEqual(['Till Burgers', 'Till Rice']);
    expect(menus[0].categories[0].products[0]).toMatchObject({ name: 'Burger', pricePence: 600, optionGroups: [{ options: [{ id: large }] }] });
  });

  it('a kitchen that accepts automatically does that for these orders too, except with an allergy', async () => {
    const where = { id: a.location.id };
    await prisma.location.update({ where, data: { autoAccept: true } });
    try {
      expect((await onScreen(await placed())).status).toBe('accepted');
      expect((await onScreen(await placed(phone()))).status).toBe('accepted');
      expect((await onScreen(await placed(order({ allergies: 'milk' })))).status).toBe('placed');
    } finally {
      await prisma.location.update({ where, data: { autoAccept: false } });
    }
  });

  it('keeps working while online orders are switched off', async () => {
    const where = { id: a.location.id };
    await prisma.location.update({ where, data: { ordersOff: true } });
    try {
      expect((await onScreen(await placed(phone()))).status).toBe('placed');
    } finally {
      await prisma.location.update({ where, data: { ordersOff: false } });
    }
  });

  it('is for admins and that kitchen’s staff only', async () => {
    for (const [token, status] of [[null, 401], [driver, 403], [southKitchen, 404], [adminB, 404]] as const) {
      await call('get', `${till()}/menu`, token).expect(status);
      await place(order(), token).expect(status);
    }
    await place(order(), admin).expect(200);
    const id = await placed(phone());
    for (const [token, status] of [[null, 401], [driver, 403], [southKitchen, 404], [adminB, 404]] as const) {
      await call('post', `/v1/orders/${id}/payment`, token, { method: 'cash' }).expect(status);
    }
  });

  it('an order to eat in: at the table, paid, and on the kitchen screen as new', async () => {
    const id = await placed(order({ kind: 'eat_in', table: ' 12 ', payment: 'card', lines: [{ productId: rice, optionIds: [], quantity: 1, note: 'no onions' }], expectedTotalPence: 1000 }));
    expect(await onScreen(id)).toMatchObject({ status: 'placed', channel: 'counter', tableLabel: '12', unpaid: false, isDelivery: false, lines: [{ note: 'no onions' }] });
    const stored = await detail(id);
    expect(stored).toMatchObject({ customerName: null, customerPhone: null, totalPence: 1000, vatPence: 167, paymentStatus: 'succeeded', paymentMethod: 'card' });
    expect(stored.history).toMatchObject([{ status: 'placed', by: 'Test kitchen' }]);
    const { collectionLeadMinutes } = await prisma.location.findUniqueOrThrow({ where: { id: a.location.id } });
    expect(stored.collectionAt).toBe(new Date(NOW.getTime() + collectionLeadMinutes * 60_000).toISOString());
    await cook(id);
    await step(id, 'complete').expect(200);
  });

  it('two brands with options on one order, at the menu’s prices', async () => {
    const id = await placed(order({ name: 'Sam' }));
    const { lines, customerName, tableLabel, paymentMethod } = await detail(id);
    expect({ customerName, tableLabel, paymentMethod }).toEqual({ customerName: 'Sam', tableLabel: null, paymentMethod: 'cash' });
    expect(lines.map((l: { brandName: string; options: string[]; lineTotalPence: number }) => [l.brandName, l.options, l.lineTotalPence])).toEqual([
      ['Till Rice', [], 1000],
      ['Till Burgers', ['Large'], 1500],
    ]);
    const list = (await call('get', '/v1/orders', kitchen).expect(200)).body.data.orders;
    expect(list.find((o: { id: string }) => o.id === id)).toMatchObject({ channel: 'counter', unpaid: false, customerName: 'Sam' });
  });

  it('refuses another total, a sold-out dish, a missing choice and another tenant’s dish; staff can’t set a price', async () => {
    const before = await prisma.order.count({ where: { tenantId: a.tenant.id } });
    const changed = async (body: object) => expect((await place(body).expect(409)).body.error.code).toBe('basket_changed');
    await changed(order({ expectedTotalPence: 1 }));
    await changed(order({ lines: [{ productId: burger, optionIds: [], quantity: 1 }], expectedTotalPence: 600 }));
    await changed(order({ lines: [{ productId: randomUUID(), optionIds: [], quantity: 1 }], expectedTotalPence: 0 }));
    await prisma.product.update({ where: { id: rice }, data: { isAvailable: false } });
    await changed(order());
    await prisma.product.update({ where: { id: rice }, data: { isAvailable: true } });
    await place(order({ totalPence: 1 })).expect(400);
    await place(order({ discountCode: 'FREE' })).expect(400);
    expect(await prisma.order.count({ where: { tenantId: a.tenant.id } })).toBe(before);
  });

  it('asks for what each kind of order needs', async () => {
    expect(await issues(order({ kind: 'eat_in' }))).toMatchObject([['table', expect.any(String)]]);
    expect(await issues(order({ kind: 'eat_in', table: ' ' }))).toEqual([['table', 'Enter the table number.']]);
    expect(await issues(order({ payment: 'later' }))).toEqual([['payment', 'Choose cash or card.']]);
    expect(await issues(phone({ name: ' ', phone: '123' }))).toEqual([['name', 'Enter the customer’s name.'], ['phone', 'Enter a UK phone number, like 07700 900123.']]);
    expect(await issues(order({ allergies: '' }))).toEqual([['allergies', 'Write what the allergy is.']]);
    expect(await issues(order({ lines: [] }))).toEqual([['lines', 'Add a dish first.']]);
  });

  it('the same order sent again or five times at once is stored once; a changed one is refused', async () => {
    const body = order();
    const answers = await Promise.all(Array.from({ length: 5 }, () => place(body).expect(200)));
    const ids = new Set(answers.map((r) => r.body.data.id));
    expect(ids.size).toBe(1);
    const [id] = ids;
    expect((await place(body).expect(200)).body.data).toEqual({ id, reference: expect.any(String), totalPence: 2500 });
    const { error } = (await place({ ...body, payment: 'card' }).expect(409)).body;
    expect(error).toMatchObject({ code: 'already_ordered', details: [{ path: 'orderId', message: id }] });
    expect(await prisma.payment.count({ where: { orderId: id as string } })).toBe(1);
  });

  it('a phone order is paid at pickup: no sale and no handing over before that', async () => {
    const before = await sales();
    const id = await placed(phone());
    expect(await onScreen(id)).toMatchObject({ channel: 'phone', unpaid: true });
    expect(await detail(id)).toMatchObject({ customerPhone: '07700900123', paymentStatus: 'pending', paymentMethod: null });
    expect(await sales()).toEqual(before);
    await cook(id);
    expect((await step(id, 'complete').expect(409)).body.error.message).toMatch(/hasn’t been paid/);
    await step(id, 'payment', { method: 'cheque' }).expect(400);

    for (let i = 0; i < 2; i++) expect((await step(id, 'payment', { method: 'card' }).expect(200)).body.data).toMatchObject({ unpaid: false, paymentMethod: 'card' });
    await step(id, 'payment', { method: 'cash' }).expect(409);
    const after = await sales();
    expect([after.orders - before.orders, after.salesPence - before.salesPence]).toEqual([1, 2500]);
    await step(id, 'complete').expect(200);
    const audit = await prisma.auditEvent.findMany({ where: { entityId: id } });
    expect(audit.filter((e) => e.action === 'order.paid')).toMatchObject([{ changes: { method: 'card', amountPence: 2500 } }]);
    expect(JSON.stringify(audit)).not.toMatch(/Test Customer|900123/);
  });

  it('two people taking the money at the same moment: one payment', async () => {
    const id = await placed(phone());
    const answers = await Promise.all(['cash', 'card'].map((method) => step(id, 'payment', { method })));
    expect(answers.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 409]);
  });

  it('cancelling: staff give the money back and say so; the payment company is not asked', async () => {
    const refund = vi.spyOn(app.get(PaymentProvider), 'refund');
    const id = await placed();
    const cancel = (body: object = {}) => step(id, 'cancel', { reason: 'sold_out', ...body }).expect(200);
    expect((await cancel()).body.data.cancellation).toEqual({ reason: 'sold_out', refunded: false, heldOnly: false });
    expect((await cancel()).body.data.cancellation.refunded).toBe(false); // asking again gives nothing back
    for (let i = 0; i < 2; i++) expect((await cancel({ moneyReturned: true })).body.data.cancellation.refunded).toBe(true);
    expect(refund).not.toHaveBeenCalled();
    expect(await prisma.auditEvent.count({ where: { entityId: id, action: 'order.refunded' } })).toBe(1);

    const unpaid = await placed(phone());
    const { cancellation, paymentStatus } = (await step(unpaid, 'cancel', { reason: 'customer_asked', moneyReturned: true }).expect(200)).body.data;
    expect([cancellation.refunded, paymentStatus]).toEqual([false, 'pending']); // nothing was paid
    await step(unpaid, 'payment', { method: 'cash' }).expect(409);
    refund.mockRestore();
  });

  it('an allergy told at the counter still has to be read by the kitchen, and isn’t in the log', async () => {
    const id = await placed(order({ allergies: 'peanuts' }));
    await step(id, 'accept').expect(409);
    await step(id, 'accept', { allergiesRead: true }).expect(200);
    expect(JSON.stringify(await prisma.auditEvent.findMany({ where: { entityId: id } }))).not.toContain('peanuts');
  });

  it('isn’t on the public order page, which is for online orders', async () => {
    const id = await placed(phone());
    await call('get', `/v1/storefront/${a.tenant.slug}/orders/${id}`).expect(404);
    await call('post', `/v1/storefront/${a.tenant.slug}/orders/${id}/feedback`, null, { rating: 1, comment: '' }).expect(404);
  });

  it('is closed for a kitchen that is switched off', async () => {
    await prisma.location.update({ where: { id: south }, data: { isActive: false } });
    await call('get', `${till(south)}/menu`, admin).expect(404);
    await place(order(), admin, south).expect(404);
  });

  it('the database refuses an online order without a customer, and a table on a phone order', async () => {
    const id = await placed(phone());
    await expect(prisma.order.update({ where: { id }, data: { customerPhone: null } })).rejects.toThrow(/orders_customer_known/);
    await expect(prisma.order.update({ where: { id }, data: { tableLabel: '4' } })).rejects.toThrow(/orders_table_at_counter/);
  });
});
