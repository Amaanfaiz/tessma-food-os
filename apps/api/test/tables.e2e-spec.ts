import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Round = { id: string; status: string; totalPence: number };

const NOW = new Date('2026-12-15T12:00:00Z');

describe('tables (e2e)', { timeout: 20_000 }, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let south: string;
  let admin: string;
  let waiter: string;
  let southWaiter: string;
  let driver: string;
  let adminB: string;
  let rice: string;

  const call = (method: 'get' | 'post' | 'patch', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const tables = (locationId = a.location.id) => `/v1/locations/${locationId}/tables`;
  let count = 0;
  const newTable = async () => (await call('post', tables(), admin, { label: `T${++count}`, seats: 4 }).expect(201)).body.data.id as string;
  const round = (billId: string | null = null, over: object = {}) => ({ idempotencyKey: randomUUID(), billId, lines: [{ productId: rice, optionIds: [], quantity: 1 }], expectedTotalPence: 1000, ...over });
  const send = (table: string, body: object, token: string | null = waiter, locationId?: string) => call('post', `${tables(locationId)}/${table}/orders`, token, body);
  const look = async (table: string) => (await call('get', `${tables()}/${table}`, waiter).expect(200)).body.data;
  const onFloor = async (table: string) => (await call('get', tables(), waiter).expect(200)).body.data.tables.find((t: { id: string }) => t.id === table);
  const pay = (table: string, bill: string, method: string | null, expectedTotalPence: number, token: string | null = waiter, locationId?: string) =>
    call('post', `${tables(locationId)}/${table}/bills/${bill}/payment`, token, { method, expectedTotalPence });
  const step = (order: string, name: string, body?: object) => call('post', `/v1/orders/${order}/${name}`, waiter, body);
  /** A table with one round on it. */
  const seated = async () => {
    const table = await newTable();
    const order = (await send(table, round()).expect(200)).body.data.id as string;
    return { table, order, bill: (await look(table)).bill.id as string };
  };
  const cook = async (order: string) => {
    await step(order, 'accept').expect(200);
    const lines = await prisma.orderLine.findMany({ where: { orderId: order }, select: { id: true } });
    await step(order, 'prep', { lineIds: lines.map((l) => l.id), to: 'ready' }).expect(200);
  };
  const sales = async () => {
    await prisma.order.updateMany({ where: { tenantId: a.tenant.id }, data: { createdAt: NOW } }); // the database's own clock isn't mocked
    return (await call('get', '/v1/reports/sales?days=1', admin).expect(200)).body.data.totals;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
    a = await createTenant(prisma, 'tables', ['Table Rice']);
    b = await createTenant(prisma, 'tablesother', ['Other']);
    const tenantId = a.tenant.id;
    south = (await prisma.location.create({ data: { tenantId, companyId: a.location.companyId, slug: 'south', name: 'South', addressLine1: '1 Test Street', city: 'Testville', postcode: 'ZZ1 1ZZ' } })).id;
    admin = await signIn(app, await createStaff(prisma, tenantId, 'admin'));
    waiter = await signIn(app, await createStaff(prisma, tenantId, 'kitchen', [a.location.id]));
    southWaiter = await signIn(app, await createStaff(prisma, tenantId, 'kitchen', [south]));
    driver = await signIn(app, await createStaff(prisma, tenantId, 'driver', [a.location.id]));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const brandId = a.brands[0].id;
    const category = await prisma.category.create({ data: { tenantId, brandId, name: 'Food' } });
    rice = (await prisma.product.create({ data: { tenantId, brandId, categoryId: category.id, taxRateId: rate.id, name: 'Rice bowl', pricePence: 1000, allergens: [] } })).id;
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('only admins set tables up; a name is used once per kitchen', async () => {
    const table = await newTable();
    for (const [token, status] of [[null, 401], [waiter, 403], [driver, 403], [adminB, 404]] as const) {
      await call('post', tables(), token, { label: 'X', seats: 2 }).expect(status);
      await call('patch', `${tables()}/${table}`, token, { seats: 2 }).expect(status);
    }
    const { label } = await onFloor(table);
    await call('post', tables(), admin, { label: ` ${label} `, seats: 2 }).expect(409);
    await call('post', tables(south), admin, { label, seats: 2 }).expect(201);
    const { details } = (await call('post', tables(), admin, { label: ' ', seats: 0 }).expect(400)).body.error;
    expect(details.map((d: { path: string }) => d.path)).toEqual(['label', 'seats']);
    expect((await call('patch', `${tables()}/${table}`, admin, { seats: 6, label: 'Window' }).expect(200)).body.data).toEqual({ id: table, label: 'Window', seats: 6, isActive: true });
    await call('patch', `${tables(south)}/${table}`, admin, { seats: 2 }).expect(404); // not that kitchen's
    expect((await prisma.auditEvent.findMany({ where: { entityId: table }, orderBy: { id: 'asc' } })).map((e) => e.action)).toEqual(['table.created', 'table.updated']);
  });

  it('is for admins and that kitchen’s staff only', async () => {
    const { table, bill } = await seated();
    for (const [token, status] of [[null, 401], [driver, 403], [southWaiter, 404], [adminB, 404]] as const) {
      await call('get', tables(), token).expect(status);
      await call('get', `${tables()}/${table}`, token).expect(status);
      await send(table, round(bill), token).expect(status);
      await pay(table, bill, 'cash', 1000, token).expect(status);
    }
    // Through a kitchen that is theirs, but not the table's.
    await call('get', `${tables(south)}/${table}`, southWaiter).expect(404);
    await send(table, round(bill), southWaiter, south).expect(404);
    await pay(table, bill, 'cash', 1000, southWaiter, south).expect(404);
    await call('get', `${tables(b.location.id)}/${table}`, adminB).expect(404);
    await send(table, round(bill), adminB, b.location.id).expect(404);
    await pay(table, bill, 'cash', 1000, adminB, b.location.id).expect(404);
    expect((await look(table)).bill.rounds).toHaveLength(1);
  });

  it('two rounds on one bill, served before anything is paid, then paid at once', async () => {
    const before = await sales();
    const table = await newTable();
    expect((await onFloor(table)).bill).toBeNull();
    const first = (await send(table, round(null, { allergies: 'peanuts', lines: [{ productId: rice, optionIds: [], quantity: 1, note: 'no onions' }] })).expect(200)).body.data.id;
    const { bill } = await look(table);
    const second = (await send(table, round(bill.id, { lines: [{ productId: rice, optionIds: [], quantity: 2 }], expectedTotalPence: 2000 })).expect(200)).body.data.id;

    const board = (await call('get', `/v1/locations/${a.location.id}/kitchen-board`, waiter).expect(200)).body.data.orders;
    expect(board.find((o: Round) => o.id === first)).toMatchObject({ channel: 'counter', tableLabel: `T${count}`, unpaid: false, allergies: 'peanuts', lines: [{ note: 'no onions' }] });
    await step(first, 'accept').expect(409); // the allergy has to be read
    await step(first, 'accept', { allergiesRead: true }).expect(200);
    await cook(second);
    expect((await onFloor(table)).bill).toMatchObject({ id: bill.id, totalPence: 3000, ready: 1, cooking: 1 });
    await step(second, 'complete').expect(200);
    expect(await look(table)).toMatchObject({
      table: { id: table, seats: 4 },
      bill: { totalPence: 3000, vatPence: 500, rounds: [{ id: first, status: 'accepted', by: 'Test kitchen', allergies: 'peanuts' }, { id: second, status: 'completed', lines: [{ name: 'Rice bowl', quantity: 2, lineTotalPence: 2000 }] }] },
    });
    // One round can't be paid on its own, and isn't a sale yet.
    expect((await step(first, 'payment', { method: 'cash' }).expect(409)).body.error.message).toMatch(/table’s bill/);
    expect((await call('get', `/v1/orders/${first}`, waiter).expect(200)).body.data).toMatchObject({ openTable: { locationId: a.location.id, tableId: table }, paymentMethod: null });
    expect(await sales()).toEqual(before);

    for (let i = 0; i < 2; i++) expect((await pay(table, bill.id, 'card', 3000).expect(200)).body.data).toEqual({ totalPence: 3000, method: 'card' });
    await pay(table, bill.id, 'cash', 3000).expect(409);
    expect((await onFloor(table)).bill).toBeNull();
    expect((await call('get', `/v1/orders/${first}`, waiter).expect(200)).body.data).toMatchObject({ openTable: null, paymentMethod: 'card', paymentStatus: 'succeeded' });
    const after = await sales();
    expect([after.orders - before.orders, after.salesPence - before.salesPence]).toEqual([2, 3000]);
    const paid = await prisma.auditEvent.findMany({ where: { entityId: table, action: 'table.paid' } });
    expect(paid).toMatchObject([{ changes: { method: 'card', amountPence: 3000 } }]);
    const log = (await call('get', '/v1/audit-events?area=orders', admin).expect(200)).body.data.events;
    expect(log).toContainEqual(expect.objectContaining({ action: 'table.paid', subject: `T${count}` }));

    // The next guests get a bill of their own.
    await send(table, round()).expect(200);
    expect((await look(table)).bill).toMatchObject({ totalPence: 1000 });
  });

  it('refuses an order meant for other guests, and an old total', async () => {
    const { table, bill } = await seated();
    const code = async (r: request.Test) => (await r.expect(409)).body.error.code;
    expect(await code(send(table, round()))).toBe('table_changed'); // thought it was free
    expect(await code(send(table, round(randomUUID())))).toBe('table_changed');
    expect(await code(send(table, round(bill, { expectedTotalPence: 1 })))).toBe('basket_changed');
    expect(await code(pay(table, bill, 'cash', 999))).toBe('table_changed');
    await pay(table, bill, null, 1000).expect(400);
    await pay(table, bill, 'cheque', 1000).expect(400);
    await pay(table, bill, 'cash', 1000).expect(200);
    expect(await code(send(table, round(bill)))).toBe('table_changed'); // they have left
    expect(await code(send(await newTable(), round(bill)))).toBe('table_changed'); // another table's bill
  });

  it('the same round sent again or five times at once is stored once', async () => {
    const table = await newTable();
    const body = round();
    const answers = await Promise.all(Array.from({ length: 5 }, () => send(table, body).expect(200)));
    expect(new Set(answers.map((r) => r.body.data.id)).size).toBe(1);
    expect((await look(table)).bill.rounds).toHaveLength(1);
    expect((await send(table, { ...body, allergies: 'milk' }).expect(409)).body.error.code).toBe('already_ordered');
  });

  it('two waiters starting the same free table at once: one bill, and the other is told', async () => {
    const table = await newTable();
    const answers = await Promise.all([send(table, round()), send(table, round())]);
    expect(answers.map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 409]);
    expect(await prisma.tableBill.count({ where: { tableId: table } })).toBe(1);
    expect((await look(table)).bill.rounds).toHaveLength(1);
  });

  it('paying while someone adds a dish or cancels a round: what is paid is what was asked', async () => {
    for (let i = 0; i < 3; i++) {
      const { table, bill } = await seated();
      const [paid, sent] = await Promise.all([pay(table, bill, 'cash', 1000), send(table, round(bill))]);
      // Whoever was second is refused, so a dish can't end up on a bill that was paid.
      expect([paid.status, sent.status].sort((x, y) => x - y)).toEqual([200, 409]);

      const other = await seated();
      const [settled, cancelled] = await Promise.all([pay(other.table, other.bill, 'cash', 1000), step(other.order, 'cancel', { reason: 'sold_out' })]);
      expect(cancelled.status).toBe(200);
      const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: other.order } });
      expect(payment.status).toBe(settled.status === 200 ? 'succeeded' : 'pending');
      if (settled.status !== 200) expect(settled.body.error.code).toBe('table_changed');
    }
  });

  it('a cancelled round is not charged; with nothing left the table is freed without paying', async () => {
    const { table, order, bill } = await seated();
    const { cancellation, paymentMethod } = (await step(order, 'cancel', { reason: 'sold_out' }).expect(200)).body.data;
    expect([cancellation.refunded, paymentMethod]).toEqual([false, null]); // nothing was paid
    expect(await look(table)).toMatchObject({ bill: { totalPence: 0, vatPence: 0, rounds: [{ status: 'cancelled' }] } });
    await pay(table, bill, 'cash', 0).expect(409);
    for (let i = 0; i < 2; i++) expect((await pay(table, bill, null, 0).expect(200)).body.data).toEqual({ totalPence: 0, method: null });
    expect((await onFloor(table)).bill).toBeNull();
  });

  it('a table with guests can’t be switched off; one that is off takes no orders', async () => {
    const { table, bill } = await seated();
    const off = () => call('patch', `${tables()}/${table}`, admin, { isActive: false });
    expect((await off().expect(409)).body.error.message).toMatch(/Guests are at this table/);
    await pay(table, bill, 'cash', 1000).expect(200);
    await off().expect(200);
    await send(table, round()).expect(409);
  });

  it('the database allows one open bill per table, closed by someone, and only table orders on it', async () => {
    const { table, bill, order } = await seated();
    const tenantId = a.tenant.id;
    await expect(prisma.tableBill.create({ data: { tenantId, tableId: table } })).rejects.toThrow(/Unique constraint/);
    await expect(prisma.tableBill.update({ where: { id: bill }, data: { closedAt: NOW } })).rejects.toThrow(/table_bills_closed_by_someone/);
    await expect(prisma.order.update({ where: { id: order }, data: { tableLabel: null } })).rejects.toThrow(/orders_bill_is_table/);
  });
});
