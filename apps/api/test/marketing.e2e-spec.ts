import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { OrderStatus } from '../src/generated/prisma/enums.js';
import type { MarketingRuleView, PreparedPage } from '../src/marketing/marketing.schemas.js';
import { MarketingTimer } from '../src/marketing/marketing.timer.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
type Kind = 'welcome' | 'birthday' | 'away';

const NOW = new Date('2026-12-15T12:00:00Z');
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const rule = (over: object = {}) => ({ isActive: true, days: 0, subject: 'Hello {name}', text: 'Hi {name}, from {business}.', discountId: null, ...over });

describe('automatic messages (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let now: { mockReturnValue: (at: Date) => unknown };
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let adminB: string;

  const http = () => request(app.getHttpServer());
  const call = (method: 'get' | 'put' | 'post', path: string, token = admin) => http()[method](`/v1/marketing${path}`).set('Authorization', `Bearer ${token}`);
  const save = (kind: Kind, over: object = {}, token = admin) => call('put', `/rules/${kind}`, token).send(rule(over));
  const run = async (token = admin): Promise<number> => (await call('post', '/run', token).expect(200)).body.data.prepared;
  const list = async (query = '', token = admin): Promise<PreparedPage> => (await call('get', `/messages${query}`, token).expect(200)).body.data;
  const view = async (kind: Kind, token = admin): Promise<MarketingRuleView> => (await call('get', '', token).expect(200)).body.data.rules.find((r: MarketingRuleView) => r.kind === kind);

  const customer = async (over: object = {}, t: Tenant = a) =>
    (await prisma.customer.create({ data: { tenantId: t.tenant.id, email: `${randomUUID()}@example.test`, name: 'Sam Test', passwordHash: 'x', offersEmail: true, createdAt: daysAgo(100), ...over } })).id;
  const ordered = (customerId: string, createdAt: Date, status: OrderStatus = 'completed') =>
    prisma.order.create({
      data: {
        tenantId: a.tenant.id, locationId: a.location.id, customerId, status, createdAt, collectionAt: createdAt, customerName: 'Test', customerPhone: '07700900123',
        subtotalPence: 500, vatPence: 0, totalPence: 500, idempotencyKey: randomUUID(), requestHash: 'x'.repeat(64), ...(status === 'cancelled' && { cancelReason: 'sold_out' as const }),
      },
    });
  const loyalty = (isActive: boolean) => {
    const rules = { isActive, pointsPerPound: 10, rewardPoints: 100, rewardPence: 50, birthdayPercent: 15, birthdayDaysAround: 1, nthOrder: 5, nthOrderPercent: 5 };
    return prisma.loyaltySettings.upsert({ where: { tenantId: a.tenant.id }, create: { tenantId: a.tenant.id, ...rules }, update: rules });
  };
  const got = (customerId: string) => prisma.marketingMessage.findMany({ where: { customerId }, orderBy: { id: 'asc' } });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
  });
  beforeEach(async () => {
    now.mockReturnValue(NOW);
    a = await createTenant(prisma, 'mkt', []);
    b = await createTenant(prisma, 'mkt-other', []);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });
  afterEach(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
  });
  afterAll(() => app.close());

  it('starts with suggestions that are all off, so nothing is prepared', async () => {
    const id = await customer({ createdAt: daysAgo(0) });
    const { rules } = (await call('get', '').expect(200)).body.data;
    expect(rules.map((r: MarketingRuleView) => [r.kind, r.isActive, r.prepared])).toEqual([['birthday', false, 0], ['welcome', false, 0], ['away', false, 0]]);
    expect((await view('welcome')).dueNow).toBe(1); // shown before anyone switches it on
    expect(await run()).toBe(0);
    expect(await got(id)).toEqual([]);
  });

  it('writes only to people who said yes: by email first, by text only with a number', async () => {
    const recent = { createdAt: daysAgo(1) };
    const both = await customer({ ...recent, offersSms: true, phone: '07700900123' });
    const textOnly = await customer({ ...recent, offersEmail: false, offersSms: true, phone: '07700900123' });
    const noNumber = await customer({ ...recent, offersEmail: false, offersSms: true });
    const saidNo = await customer({ ...recent, offersEmail: false, phone: '07700900123' });
    await save('welcome').expect(200);
    expect(await run()).toBe(2);
    const stop = `You get this because you said yes to offers from ${a.tenant.name}. You can stop them at any time in your account.`;
    const body = `Hi Sam, from ${a.tenant.name}.\n\n${stop}`;
    expect(await got(both)).toMatchObject([{ channel: 'email', subject: 'Hello Sam', body, kind: 'welcome' }]);
    expect(await got(textOnly)).toMatchObject([{ channel: 'sms', subject: null, body }]);
    expect([...(await got(noNumber)), ...(await got(saidNo))]).toEqual([]);
  });

  it('welcomes once, and never everyone who joined long ago', async () => {
    const fresh = await customer({ createdAt: daysAgo(3) });
    const early = await customer({ createdAt: daysAgo(1) });
    const old = await customer({ createdAt: daysAgo(10) });
    await save('welcome', { days: 2 }).expect(200);
    expect([await run(), await run()]).toEqual([1, 0]);
    now.mockReturnValue(new Date(NOW.getTime() + 2 * DAY));
    expect(await run()).toBe(1);
    expect([(await got(fresh)).length, (await got(early)).length, (await got(old)).length]).toEqual([1, 1, 0]);
  });

  it('two runs at the same time write each message once', async () => {
    await Promise.all(Array.from({ length: 5 }, () => customer({ createdAt: daysAgo(1) })));
    await save('welcome').expect(200);
    expect((await Promise.all([run(), run(), run()])).reduce((x, y) => x + y)).toBe(5);
  });

  it('a birthday message comes once a year, also when the date in the account changes', async () => {
    await loyalty(true);
    const id = await customer({ birthDay: 16, birthMonth: 12 });
    await customer({ birthDay: 18, birthMonth: 12 }); // too early
    await save('birthday', { days: 1, text: '{percent}% off, {name}' }).expect(200);
    expect(await run()).toBe(1);
    expect((await got(id))[0]).toMatchObject({ occasion: '2026', body: expect.stringMatching(/^15% off, Sam\n/) });
    await prisma.customer.update({ where: { id }, data: { birthDay: 17 } });
    now.mockReturnValue(new Date(NOW.getTime() + 2 * DAY));
    await run();
    expect(await got(id)).toHaveLength(1);
  });

  it('never tells staff whose birthday it is', async () => {
    await customer({ birthDay: 15, birthMonth: 12, name: 'Secret Birthday' });
    await save('birthday').expect(200);
    await run();
    const res = await call('get', '/messages').expect(200);
    expect(res.body.data.messages).toEqual([{ id: expect.any(String), kind: 'birthday', channel: 'email', at: NOW.toISOString(), customer: null, subject: null, body: null }]);
    expect(JSON.stringify((await call('get', '').expect(200)).body)).not.toContain('Secret');
  });

  it('misses people once each time they stay away, counting real orders only', async () => {
    const away = await customer();
    await ordered(away, daysAgo(61));
    const cancelledSince = await customer();
    await ordered(cancelledSince, daysAgo(70));
    await ordered(cancelledSince, daysAgo(2), 'cancelled');
    const regular = await customer();
    await ordered(regular, daysAgo(90));
    await ordered(regular, daysAgo(5));
    const never = await customer();
    const longGone = await customer({ createdAt: daysAgo(500) });
    await ordered(longGone, daysAgo(400));
    await save('away', { days: 60 }).expect(200);
    expect((await view('away')).dueNow).toBe(2);
    expect(await run()).toBe(2);
    for (const id of [regular, never, longGone]) expect(await got(id)).toEqual([]);
    now.mockReturnValue(new Date(NOW.getTime() + 30 * DAY));
    await run();
    expect(await got(away)).toHaveLength(1); // still the same absence
    await ordered(away, new Date(NOW.getTime() + 31 * DAY));
    now.mockReturnValue(new Date(NOW.getTime() + 95 * DAY));
    await run();
    expect(await got(away)).toHaveLength(2);
  });

  it('at most one message a week per customer', async () => {
    const id = await customer({ createdAt: daysAgo(100), birthDay: 15, birthMonth: 12 });
    await ordered(id, daysAgo(80));
    await save('birthday').expect(200);
    await save('away', { days: 60 }).expect(200);
    expect(await run()).toBe(1);
    now.mockReturnValue(new Date(NOW.getTime() + 6 * DAY));
    expect(await run()).toBe(0);
    now.mockReturnValue(new Date(NOW.getTime() + 8 * DAY));
    expect(await run()).toBe(1);
    expect((await got(id)).map((m) => m.kind)).toEqual(['birthday', 'away']);
  });

  it('holds back a message whose code stopped working or whose birthday offer is off', async () => {
    const id = await customer({ birthDay: 15, birthMonth: 12, createdAt: daysAgo(1) });
    const discount = await prisma.discount.create({ data: { tenantId: a.tenant.id, code: 'HELLO10', kind: 'percent', value: 10, firstDay: daysAgo(10), isActive: false } });
    await save('welcome', { text: 'Use {code}', discountId: discount.id }).expect(200);
    await save('birthday', { text: '{percent}% off' }).expect(200);
    expect([(await view('welcome')).problem, (await view('birthday')).problem]).toEqual(['code_not_active', 'no_birthday_offer']);
    expect(await run()).toBe(0);
    await prisma.discount.update({ where: { id: discount.id }, data: { isActive: true } });
    expect((await view('welcome')).problem).toBeNull();
    expect(await run()).toBe(1);
    expect((await got(id))[0].body).toMatch(/^Use HELLO10\n/);
  });

  it('checks the words, the days and the code, and says which field is wrong', async () => {
    const discount = await prisma.discount.create({ data: { tenantId: a.tenant.id, code: 'MINE10', kind: 'percent', value: 10, firstDay: daysAgo(1) } });
    const others = await prisma.discount.create({ data: { tenantId: b.tenant.id, code: 'THEIRS', kind: 'percent', value: 10, firstDay: daysAgo(1) } });
    const cases: [Kind, object, string][] = [
      ['welcome', { days: 15 }, 'days'],
      ['away', { days: 13 }, 'days'],
      ['welcome', { days: 1.5 }, 'days'],
      ['welcome', { text: '' }, 'text'],
      ['welcome', { text: 'x'.repeat(301) }, 'text'],
      ['welcome', { text: 'Hi {email}' }, 'text'],
      ['welcome', { subject: '{percent}% off' }, 'subject'],
      ['welcome', { subject: 'two\nlines' }, 'subject'],
      ['welcome', { text: 'Use {code}' }, 'discountId'],
      ['welcome', { discountId: discount.id }, 'text'],
      ['welcome', { text: 'Use {code}', discountId: others.id }, 'discountId'],
    ];
    for (const [kind, over, path] of cases) {
      const { body } = await save(kind, over).expect(400);
      expect(body.error.details[0].path.split('.').at(-1), JSON.stringify(over)).toBe(path);
    }
    await call('put', '/rules/newsletter').send(rule()).expect(400);
    await save('welcome', { tenantId: b.tenant.id }).expect(400);
    expect(await prisma.marketingRule.count({ where: { tenantId: a.tenant.id } })).toBe(0);
  });

  it('is for admins only, and records who changed or ran it', async () => {
    const kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    const driver = await signIn(app, await createStaff(prisma, a.tenant.id, 'driver'));
    for (const token of [kitchen, driver]) {
      await call('get', '', token).expect(403);
      await call('get', '/messages', token).expect(403);
      await call('post', '/run', token).expect(403);
      await save('welcome', {}, token).expect(403);
    }
    await http().get('/v1/marketing').expect(401);
    await save('welcome').expect(200);
    await run();
    const events = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, action: { startsWith: 'marketing.' } }, orderBy: { id: 'asc' } });
    expect(events.map((e) => [e.action, e.changes])).toEqual([
      ['marketing.updated', { kind: 'welcome', isActive: true, days: 0, subject: 'Hello {name}', text: 'Hi {name}, from {business}.', code: null }],
      ['marketing.run', { messages: 0 }],
    ]);
  });

  it('keeps shops apart: rules, messages and runs', async () => {
    const mine = await customer({ createdAt: daysAgo(1) });
    const theirs = await customer({ createdAt: daysAgo(1) }, b);
    await save('welcome').expect(200);
    expect(await run(adminB)).toBe(0); // b has nothing on, whatever a does
    expect(await run()).toBe(1);
    expect((await got(mine)).length).toBe(1);
    expect(await got(theirs)).toEqual([]);
    expect((await list('', adminB)).messages).toEqual([]);
    expect(await view('welcome', adminB)).toMatchObject({ isActive: false, prepared: 0, dueNow: 1 });
  });

  it('the timer does every shop that has something on, and turning pages leaves no gaps', async () => {
    for (let i = 0; i < 5; i++) await customer({ createdAt: daysAgo(1), name: `Person${i} X` });
    const other = await customer({ createdAt: daysAgo(1) }, b);
    await save('welcome').expect(200);
    await save('welcome', {}, adminB).expect(200);
    await app.get(MarketingTimer).runAll();
    expect(await got(other)).toHaveLength(1);
    const names: string[] = [];
    let cursor: string | null = null;
    do {
      const page: PreparedPage = await list(`?limit=2${cursor ? `&cursor=${cursor}` : ''}`);
      names.push(...page.messages.map((m) => m.customer?.name ?? ''));
      cursor = page.nextCursor;
    } while (cursor);
    expect(names.toSorted()).toEqual([0, 1, 2, 3, 4].map((i) => `Person${i} X`));
  });

  it('deleting the account deletes the messages', async () => {
    const id = await customer({ createdAt: daysAgo(1) });
    await save('welcome').expect(200);
    await run();
    await prisma.customer.delete({ where: { id } });
    expect(await got(id)).toEqual([]);
  });
});
