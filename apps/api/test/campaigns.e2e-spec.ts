import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import type { CampaignView } from '../src/marketing/campaigns.schemas.js';
import { BATCH, CampaignsService, LATE_HOURS } from '../src/marketing/campaigns.service.js';
import { MarketingTimer } from '../src/marketing/marketing.timer.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;
const NOW = new Date('2026-12-15T12:00:00Z'); // winter: London is on UTC
const at = (iso: string) => new Date(iso);

describe('offers to everyone who said yes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let now: { mockReturnValue: (at: Date) => unknown };
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;

  const http = () => request(app.getHttpServer());
  const call = (method: 'get' | 'put' | 'post', path: string, token = admin) => http()[method](`/v1/marketing/campaigns${path}`).set('Authorization', `Bearer ${token}`);
  const words = (over: object = {}) => ({ subject: 'Merry Christmas from {business}', text: 'Hi {name}, a treat for you.', discountId: null, ...over });
  const draft = async (over: object = {}): Promise<CampaignView> => (await call('post', '').send(words(over)).expect(201)).body.data;
  const get = async (id: string): Promise<CampaignView> => (await call('get', `/${id}`).expect(200)).body.data;
  const release = (id: string, when: { day: string; time: string } | null = null, token = admin) => call('post', `/${id}/release`, token).send({ at: when });
  const got = (customerId: string) => prisma.marketingMessage.findMany({ where: { customerId } });
  const tick = () => app.get(MarketingTimer).runOffers();
  const customer = async (over: object = {}, t = a) =>
    (await prisma.customer.create({ data: { tenantId: t.tenant.id, email: `${randomUUID()}@example.test`, name: 'Sam Test', passwordHash: 'x', offersEmail: true, ...over } })).id;
  const code = (over: object = {}, t = a) =>
    prisma.discount.create({ data: { tenantId: t.tenant.id, code: 'XMAS', kind: 'percent', value: 15, firstDay: at('2026-12-01'), lastDay: at('2026-12-26'), ...over } });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    now = vi.spyOn(app.get(Clock), 'now').mockReturnValue(NOW);
  });
  beforeEach(async () => {
    now.mockReturnValue(NOW);
    a = await createTenant(prisma, 'offer', []);
    b = await createTenant(prisma, 'offer-other', []);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });
  afterEach(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
  });
  afterAll(() => app.close());

  it('goes at once to everyone who said yes, once each, by the way they allow', async () => {
    const both = await customer({ offersSms: true, phone: '07700900001' });
    const sms = await customer({ offersEmail: false, offersSms: true, phone: '07700900002' });
    const no = await customer({ offersEmail: false });
    const noPhone = await customer({ offersEmail: false, offersSms: true });
    const other = await customer({}, b);
    // A message this week doesn't hold an offer back.
    await prisma.marketingMessage.create({ data: { tenantId: a.tenant.id, customerId: both, kind: 'welcome', occasion: 'welcome', channel: 'email', subject: 'x', body: 'x', createdAt: NOW } });
    const { id, people, status } = await draft();
    expect({ people, status }).toEqual({ people: { email: 1, sms: 1 }, status: 'draft' });
    const done = (await release(id).expect(200)).body.data;
    expect(done).toMatchObject({ status: 'done', recipients: 2, sendAt: NOW.toISOString() });
    const mail = (await got(both)).find((m) => m.kind === 'offer');
    expect(mail).toMatchObject({ channel: 'email', subject: `Merry Christmas from ${a.tenant.name}` });
    expect(mail?.body).toMatch(/^Hi Sam, a treat for you\.\n\nYou get this because .* You can stop them at any time/);
    expect(await got(sms)).toMatchObject([{ channel: 'sms', subject: null }]);
    for (const nobody of [no, noPhone, other]) expect(await got(nobody)).toEqual([]);
    await release(id).expect(409);
    await tick();
    expect(await prisma.marketingMessage.count({ where: { tenantId: a.tenant.id, kind: 'offer' } })).toBe(2);
    const page = (await http().get('/v1/marketing/messages').set('Authorization', `Bearer ${admin}`).expect(200)).body.data;
    expect(page.messages[0]).toMatchObject({ kind: 'offer', customer: { name: 'Sam Test' } });
    const log = await prisma.auditEvent.findMany({ where: { tenantId: a.tenant.id, entityType: 'campaign' }, orderBy: { id: 'asc' } });
    expect(log.map((e) => e.action)).toEqual(['campaign.created', 'campaign.released']);
  });

  it('adds the terms of the code itself: kitchens, hours and last day', async () => {
    await customer();
    const { id: discountId } = await code({ minSpendPence: 2000, fromMinute: 1020, untilMinute: 1260 });
    await prisma.discountLocation.create({ data: { tenantId: a.tenant.id, discountId, locationId: a.location.id } });
    const c = await draft({ text: 'Use {code}, {name}.', discountId });
    expect(c.example.body).toMatch(/^Use XMAS, Sam\.\n\n/);
    expect(c.example.body).toContain(`Code XMAS: 15% off orders from £20. Only at ${a.location.name}. Order between 17:00 and 21:00. Last day: 26 December 2026.`);
    expect(c).toMatchObject({ code: 'XMAS', used: { orders: 0, givenPence: 0 }, problem: null });
  });

  it('waits for the planned time, by the kitchens’ clock, and can be stopped and changed before', async () => {
    const id1 = await customer();
    const { id } = await draft();
    const planned = (await release(id, { day: '2026-12-18', time: '17:00' }).expect(200)).body.data;
    expect(planned).toMatchObject({ status: 'scheduled', sendAt: '2026-12-18T17:00:00.000Z', recipients: null });
    await call('put', `/${id}`).send(words()).expect(409);
    now.mockReturnValue(at('2026-12-18T16:59:00Z'));
    await tick();
    expect(await got(id1)).toEqual([]);
    expect((await call('post', `/${id}/stop`).expect(200)).body.data).toMatchObject({ status: 'draft', sendAt: null });
    now.mockReturnValue(at('2026-12-18T17:00:00Z'));
    await tick();
    expect(await got(id1)).toEqual([]);
    await call('put', `/${id}`).send(words({ text: 'Changed.' })).expect(200);
    await release(id, { day: '2026-12-18', time: '18:00' }).expect(200);
    const late = await customer(); // said yes after it was planned
    await prisma.customer.update({ where: { id: id1 }, data: { offersEmail: false } }); // and this one stopped
    now.mockReturnValue(at('2026-12-18T18:00:30Z'));
    await Promise.all([tick(), app.get(CampaignsService).prepare(a.tenant.id, id)]);
    expect(await got(id1)).toEqual([]);
    expect((await got(late)).map((m) => m.body)).toEqual([expect.stringMatching(/^Changed\./)]);
    expect(await get(id)).toMatchObject({ status: 'done', recipients: 1 });
    await call('post', `/${id}/stop`).expect(409);
  });

  it('uses summer time when the kitchen does', async () => {
    await customer();
    const { id } = await draft();
    expect((await release(id, { day: '2027-06-01', time: '17:00' }).expect(200)).body.data.sendAt).toBe('2027-06-01T16:00:00.000Z');
  });

  it('writes to many people in groups, and goes on after a restart without a second message', async () => {
    const total = BATCH + 3;
    await prisma.customer.createMany({ data: Array.from({ length: total }, (_, i) => ({ tenantId: a.tenant.id, email: `many${i}@example.test`, name: 'Many Test', passwordHash: 'x', offersEmail: true })) });
    const { id } = await draft();
    await release(id, { day: '2026-12-15', time: '12:01' }).expect(200);
    // As if the server stopped after some of them.
    const some = await prisma.customer.findMany({ where: { tenantId: a.tenant.id }, take: 2, select: { id: true } });
    await prisma.marketingMessage.createMany({ data: some.map((c) => ({ tenantId: a.tenant.id, customerId: c.id, kind: 'offer' as const, occasion: id, channel: 'email' as const, subject: 'x', body: 'x' })) });
    now.mockReturnValue(at('2026-12-15T12:02:00Z'));
    await tick();
    await tick();
    expect(await get(id)).toMatchObject({ status: 'done', recipients: total });
    expect(await prisma.marketingMessage.count({ where: { tenantId: a.tenant.id } })).toBe(total);
  });

  it('keeps what people already got when it is stopped halfway', async () => {
    const first = await customer();
    const second = await customer();
    const { id } = await draft();
    await release(id, { day: '2026-12-15', time: '12:01' }).expect(200);
    await prisma.marketingMessage.create({ data: { tenantId: a.tenant.id, customerId: first, kind: 'offer', occasion: id, channel: 'email', subject: 'x', body: 'x' } });
    expect((await call('post', `/${id}/stop`).expect(200)).body.data).toMatchObject({ status: 'stopped', recipients: 1 });
    now.mockReturnValue(at('2026-12-15T12:02:00Z'));
    await tick();
    expect(await got(second)).toEqual([]);
    await release(id).expect(409);
  });

  it('never goes out with a code that doesn’t work that day, or much too late', async () => {
    const id1 = await customer();
    const { id: discountId } = await code();
    const { id } = await draft({ discountId });
    await release(id, { day: '2026-12-27', time: '10:00' }).expect(409); // the code's last day is the 26th
    await release(id, { day: '2026-12-20', time: '10:00' }).expect(200);
    await prisma.discount.update({ where: { id: discountId }, data: { isActive: false } });
    now.mockReturnValue(at('2026-12-20T10:00:00Z'));
    await tick();
    expect(await get(id)).toMatchObject({ status: 'draft', problem: 'code_not_active' });
    const plain = await draft();
    await release(plain.id, { day: '2026-12-21', time: '10:00' }).expect(200);
    now.mockReturnValue(new Date(at('2026-12-21T10:01:00Z').getTime() + LATE_HOURS * 3_600_000));
    await tick();
    expect(await get(plain.id)).toMatchObject({ status: 'draft' });
    expect(await got(id1)).toEqual([]);
  });

  it('can announce a code that starts later', async () => {
    await customer();
    const { id: discountId } = await code({ firstDay: at('2026-12-24') });
    const { id } = await draft({ discountId });
    const done = (await release(id).expect(200)).body.data;
    expect(done.status).toBe('done');
    expect(done.example.body).toContain('From 24 December 2026 to 26 December 2026.');
  });

  it('refuses what can’t be right', async () => {
    const { id } = await draft();
    expect((await release(id).expect(409)).body.error.message).toContain('Nobody has said yes');
    await customer();
    const bad = async (when: { day: string; time: string }, path: string) => expect((await release(id, when).expect(400)).body.error.details[0].path).toBe(path);
    await bad({ day: '2026-12-15', time: '11:59' }, 'at.time');
    await bad({ day: '2027-03-28', time: '01:30' }, 'at.time'); // the clocks skip it
    await bad({ day: '2028-06-01', time: '10:00' }, 'at.day');
    await bad({ day: '2026-12-16', time: '25:00' }, 'at.time');
    await call('post', `/${id}/release`).send({}).expect(400);
    const other = await code({}, b);
    for (const [path, over] of [['discountId', { text: 'Use {code}' }], ['discountId', { discountId: other.id }], ['text', { text: '{percent}% off' }], ['subject', { subject: '' }]] as const) {
      expect((await call('post', '').send(words(over)).expect(400)).body.error.details[0].path).toBe(path);
    }
  });

  it('is for this shop’s admins only', async () => {
    await customer();
    const { id } = await draft();
    for (const [method, path, body] of [['get', '', undefined], ['get', `/${id}`, undefined], ['post', '', words()], ['put', `/${id}`, words()], ['post', `/${id}/release`, { at: null }], ['post', `/${id}/stop`, undefined]] as const) {
      await call(method, path, kitchen).send(body).expect(403);
      await http()[method](`/v1/marketing/campaigns${path}`).send(body).expect(401);
      if (path) await call(method, path, adminB).send(body).expect(404);
    }
    expect((await call('get', '', adminB).expect(200)).body.data).toEqual([]);
    expect((await get(id)).status).toBe('draft');
    expect((await http().put('/v1/marketing/rules/offer').set('Authorization', `Bearer ${admin}`).send({ isActive: true, days: 0, subject: 'x', text: 'x', discountId: null })).status).toBe(400);
  });
});
