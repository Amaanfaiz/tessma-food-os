import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { beforeEach } from 'vitest';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const NEAR = { name: 'Near', postcodes: ['WA14'], feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 };
const FAR = { name: 'Far', postcodes: ['M33', 'WA14 9'], feePence: 349, minOrderPence: 1800, minMinutes: 45, maxMinutes: 60 };
const terms = ({ feePence, minOrderPence, minMinutes, maxMinutes }: typeof NEAR) => ({ feePence, minOrderPence, minMinutes, maxMinutes });

describe('delivery areas (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  let admin: string;
  let kitchen: string;
  let adminB: string;

  const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, token?: string | null, body?: object) => {
    const req = request(app.getHttpServer())[method](path);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  };
  const at = (t: Tenant, rest: string) => `/v1/locations/${t.location.id}/${rest}`;
  const add = (body: object, token: string | null = admin, t: Tenant = a) => call('post', at(t, 'delivery-areas'), token, body);
  const pause = (paused: boolean) => call('put', at(a, 'delivery'), admin, { paused }).expect(200);
  const check = (postcode: unknown, t: Tenant = a) => call('post', `/v1/storefront/${t.tenant.slug}/locations/main/delivery-check`, null, { postcode });
  const answer = async (postcode: string, t: Tenant = a) => (await check(postcode, t).expect(200)).body.data;
  const problem = (res: { body: { error: { details: { path: string; message: string }[] } } }) => res.body.error.details[0];

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'deliver', []);
    b = await createTenant(prisma, 'deliverother', []);
    admin = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchen = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });
  beforeEach(async () => {
    await prisma.deliveryArea.deleteMany({ where: { tenantId: { in: [a.tenant.id, b.tenant.id] } } });
    await prisma.location.update({ where: { id: a.location.id }, data: { deliveryPaused: false } });
  });
  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('tells a customer the fee, minimum and time for their postcode, however they type it', async () => {
    expect(await answer('WA14 1AB')).toEqual({ postcode: 'WA14 1AB', delivers: false, reason: 'no_delivery' });
    await add(NEAR).expect(201);
    await add(FAR).expect(201);
    for (const typed of ['WA14 1AB', 'wa141ab', ' wa14  1ab ']) expect(await answer(typed)).toEqual({ postcode: 'WA14 1AB', delivers: true, ...terms(NEAR) });
    expect(await answer('M33 2AA')).toMatchObject(terms(FAR));
    expect(await answer('M3 3AA')).toEqual({ postcode: 'M3 3AA', delivers: false, reason: 'outside' });
    expect(await answer('WA1 4AB')).toMatchObject({ delivers: false });
  });

  it('the most exact code decides', async () => {
    await add(NEAR).expect(201);
    await add(FAR).expect(201); // has WA14 9
    expect(await answer('WA14 9ZZ')).toMatchObject({ feePence: 349 });
    expect(await answer('WA14 8ZZ')).toMatchObject({ feePence: 199 });
  });

  it('refuses half a postcode and nonsense', async () => {
    for (const bad of ['WA14', '', 'hello', 'WA14 1AB; DROP', 12, null, 'W'.repeat(500)]) expect(problem(await check(bad).expect(400)).path).toBe('postcode');
  });

  it('pausing stops deliveries and keeps the areas; the shop page knows', async () => {
    const shown = async () => (await call('get', `/v1/storefront/${a.tenant.slug}`).expect(200)).body.data.locations[0].delivery;
    expect(await shown()).toBe('none');
    await add(NEAR).expect(201);
    expect(await shown()).toBe('on');
    expect((await pause(true)).body.data).toMatchObject({ paused: true, areas: [{ name: 'Near' }] });
    await pause(true); // twice is fine
    expect(await shown()).toBe('paused');
    expect(await answer('WA14 1AB')).toMatchObject({ delivers: false, reason: 'paused' });
    expect(await answer('M1 1AA')).toMatchObject({ reason: 'outside' }); // pausing isn't why
    await pause(false);
    expect(await answer('WA14 1AB')).toMatchObject({ delivers: true });
  });

  it('admins change and remove areas, and each change is in the activity log', async () => {
    const { areas } = (await add({ ...NEAR, postcodes: [' wa15 ', 'wa14', 'WA14'] }).expect(201)).body.data;
    expect(areas).toEqual([{ id: expect.any(String), ...NEAR, postcodes: ['WA14', 'WA15'] }]);
    const path = `/v1/delivery-areas/${areas[0].id}`;
    const changed = { ...NEAR, postcodes: ['WA15'], feePence: 0 };
    expect((await call('put', path, admin, changed).expect(200)).body.data.areas).toEqual([{ id: areas[0].id, ...changed }]);
    expect(await answer('WA14 1AB')).toMatchObject({ reason: 'outside' });
    expect(await answer('WA15 1AB')).toMatchObject({ feePence: 0 });
    expect((await call('delete', path, admin).expect(200)).body.data.areas).toEqual([]);
    await call('delete', path, admin).expect(404);
    await call('put', path, admin, NEAR).expect(404);
    const { events } = (await call('get', '/v1/audit-events?area=locations', admin).expect(200)).body.data;
    expect(events.slice(0, 3).map((e: { action: string }) => e.action)).toEqual(['location.delivery_area_removed', 'location.delivery_area_changed', 'location.delivery_area_added']);
    expect(events[0]).toMatchObject({ subject: a.location.name, changes: { name: 'Near' } });
  });

  it('a postcode can’t be in two areas of a kitchen, also when two admins save at once', async () => {
    await add(NEAR).expect(201);
    expect(problem(await add({ ...FAR, postcodes: ['M33', 'WA14'] }).expect(400))).toEqual({ path: 'postcodes', message: 'WA14 is already in “Near”.' });
    expect((await call('get', at(a, 'delivery'), admin).expect(200)).body.data.areas).toHaveLength(1); // nothing half saved
    const both = await Promise.all(['One', 'Two'].map((name) => add({ ...FAR, name })));
    expect(both.map((r) => r.status).toSorted((x, y) => x - y)).toEqual([201, 400]);
    await add(NEAR, adminB, b).expect(201); // another business may
  });

  it.each([
    [{ name: ' ' }, 'name'], [{ postcodes: [] }, 'postcodes'], [{ postcodes: ['WA141'] }, 'postcodes'], [{ postcodes: ['WA14 1AB'] }, 'postcodes'],
    [{ feePence: -1 }, 'feePence'], [{ feePence: 1.5 }, 'feePence'], [{ minOrderPence: 50_001 }, 'minOrderPence'],
    [{ minMinutes: 0 }, 'minMinutes'], [{ minMinutes: 50 }, 'maxMinutes'], [{ maxMinutes: 241 }, 'maxMinutes'],
  ])('refuses %j', async (over, field) => {
    expect(problem(await add({ ...NEAR, ...over }).expect(400)).path.split('.')[0]).toBe(field);
  });

  it('AC-07: staff read, only admins change, never another tenant', async () => {
    const { areas } = (await add(NEAR).expect(201)).body.data;
    const area = `/v1/delivery-areas/${areas[0].id}`;
    await call('get', at(a, 'delivery'), kitchen).expect(200);
    const writes = [['post', at(a, 'delivery-areas'), NEAR], ['put', at(a, 'delivery'), { paused: true }], ['put', area, NEAR], ['delete', area, undefined]] as const;
    for (const [method, path, body] of writes) {
      await call(method, path, null, body).expect(401);
      await call(method, path, kitchen, body).expect(403);
      await call(method, path, adminB, body).expect(404);
    }
    await call('get', at(a, 'delivery'), adminB).expect(404);
    await call('get', at(a, 'delivery')).expect(401);
    expect(await answer('WA14 1AB', b)).toMatchObject({ reason: 'no_delivery' });
    expect(await answer('WA14 1AB')).toMatchObject({ delivers: true });
    await prisma.location.update({ where: { id: a.location.id }, data: { isActive: false } });
    await check('WA14 1AB').expect(404);
    await prisma.location.update({ where: { id: a.location.id }, data: { isActive: true } });
  });
});
