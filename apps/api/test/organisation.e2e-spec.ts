import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('organisation endpoints, roles and tenant isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant;
  let b: Tenant;
  /** Tokens: admin and kitchen of tenant A, admin of tenant B. */
  let adminA: string;
  let kitchenA: string;
  let adminB: string;

  const as = (token: string) => {
    const server = app.getHttpServer();
    const auth = (req: request.Test) => req.set('Authorization', `Bearer ${token}`);
    return {
      get: (path: string) => auth(request(server).get(path)),
      post: (path: string, body: object) => auth(request(server).post(path)).send(body),
      patch: (path: string, body: object) => auth(request(server).patch(path)).send(body),
      put: (path: string, body: object) => auth(request(server).put(path)).send(body),
    };
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'alpha', ['Alpha Burgers', 'Alpha Wings']);
    b = await createTenant(prisma, 'beta', ['Beta Biryani']);
    adminA = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchenA = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('every organisation route needs sign-in', async () => {
    const server = app.getHttpServer();
    for (const path of ['/v1/companies', '/v1/brands', '/v1/locations', `/v1/brands/${a.brands[0].id}`]) {
      const res = await request(server).get(path).expect(401);
      expect(res.body.error.code).toBe('unauthenticated');
    }
    // The old Phase 1 header gives no access any more.
    await request(server).get('/v1/brands').set('X-Tenant-Id', a.tenant.id).expect(401);
    await request(server).post('/v1/brands').send({}).expect(401);
  });

  describe('reading (any role)', () => {
    it("lists only the signed-in user's own brands, for admin and kitchen", async () => {
      for (const token of [adminA, kitchenA]) {
        const res = await as(token).get('/v1/brands').expect(200);
        expect(res.body.data.map((x: { name: string }) => x.name)).toEqual(['Alpha Burgers', 'Alpha Wings']);
        expect(res.body.data[0]).not.toHaveProperty('tenantId');
      }
    });

    it('lists own companies and locations with the brands trading there', async () => {
      expect((await as(adminB).get('/v1/companies').expect(200)).body.data).toEqual([{ id: b.company.id, name: 'beta Co' }]);
      const res = await as(adminB).get('/v1/locations').expect(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ name: 'beta Kitchen', brandIds: [b.brands[0].id] });
    });

    it("AC-07: another tenant's brand or location is 404, indistinguishable from a missing one", async () => {
      const other = await as(adminA).get(`/v1/brands/${b.brands[0].id}`).expect(404);
      const missing = await as(adminA).get(`/v1/brands/${randomUUID()}`).expect(404);
      expect(other.body).toEqual(missing.body);
      expect(other.body).toEqual({ error: { code: 'not_found', message: 'Brand not found.' } });
      await as(adminA).get(`/v1/locations/${b.location.id}`).expect(404);
    });

    it('400 validation_failed with field details for a malformed id', async () => {
      const res = await as(adminA).get('/v1/brands/123').expect(400);
      expect(res.body.error).toMatchObject({ code: 'validation_failed', details: [{ path: '', message: 'Must be a UUID.' }] });
    });
  });

  describe('brands (admin only)', () => {
    const newBrand = () => ({
      companyId: a.company.id,
      name: '  Alpha Tacos ',
      slug: `alpha-tacos-${randomUUID().slice(0, 6)}`,
      primaryColor: '#1A7F37',
    });

    it('creates a brand, normalises input and records who did it', async () => {
      const input = newBrand();
      const res = await as(adminA).post('/v1/brands', input).expect(201);
      expect(res.body.data).toMatchObject({ name: 'Alpha Tacos', slug: input.slug, primaryColor: '#1a7f37', description: '', isActive: true });
      const audit = await prisma.auditEvent.findFirst({ where: { tenantId: a.tenant.id, action: 'brand.created', entityId: res.body.data.id } });
      expect(audit?.changes).toMatchObject({ name: 'Alpha Tacos', primaryColor: '#1a7f37' });
    });

    it('403 forbidden for the kitchen role, and nothing is created', async () => {
      const input = newBrand();
      const res = await as(kitchenA).post('/v1/brands', input).expect(403);
      expect(res.body.error.code).toBe('forbidden');
      expect(await prisma.brand.count({ where: { slug: input.slug } })).toBe(0);
      await as(kitchenA).patch(`/v1/brands/${a.brands[0].id}`, { name: 'Hacked' }).expect(403);
    });

    it('400 with a message per field for bad input', async () => {
      const res = await as(adminA)
        .post('/v1/brands', { companyId: a.company.id, name: '', slug: 'Bad Slug', primaryColor: 'red' })
        .expect(400);
      const paths = res.body.error.details.map((d: { path: string }) => d.path).sort();
      expect(paths).toEqual(['name', 'primaryColor', 'slug']);
    });

    it('refuses brand addresses the website needs for its own pages', async () => {
      for (const slug of ['basket', 'checkout', 'orders']) {
        await as(adminA).post('/v1/brands', { ...newBrand(), slug }).expect(400);
      }
    });

    it('409 conflict for a slug already used in the tenant; another tenant may use it', async () => {
      const slug = a.brands[0].slug;
      const res = await as(adminA).post('/v1/brands', { ...newBrand(), slug }).expect(409);
      expect(res.body.error.code).toBe('conflict');
      await as(adminB).post('/v1/brands', { companyId: b.company.id, name: 'Same slug', slug, primaryColor: '#000000' }).expect(201);
    });

    it("404 when creating under another tenant's company", async () => {
      const res = await as(adminA).post('/v1/brands', { ...newBrand(), companyId: b.company.id }).expect(404);
      expect(res.body.error.message).toBe('Company not found.');
    });

    it('updates own brand fields, including deactivating it', async () => {
      const id = a.brands[1].id;
      const res = await as(adminA).patch(`/v1/brands/${id}`, { description: 'Wings and dips.', isActive: false }).expect(200);
      expect(res.body.data).toMatchObject({ id, description: 'Wings and dips.', isActive: false, name: 'Alpha Wings' });
    });

    it('a brand can have a photo, or none', async () => {
      const url = `/v1/brands/${a.brands[1].id}`;
      expect((await as(adminA).patch(url, { photo: 'fried_chicken' }).expect(200)).body.data.photo).toBe('fried_chicken');
      expect((await as(adminA).patch(url, { photo: null }).expect(200)).body.data.photo).toBeNull();
      await as(adminA).patch(url, { photo: '../secret' }).expect(400);
      await as(kitchenA).patch(url, { photo: 'waffle' }).expect(403);
    });

    it('a brand can have a drawing, or none', async () => {
      const url = `/v1/brands/${a.brands[1].id}`;
      expect((await as(adminA).patch(url, { picture: 'chicken_wings' }).expect(200)).body.data.picture).toBe('chicken_wings');
      expect((await as(adminA).patch(url, { picture: null }).expect(200)).body.data.picture).toBeNull();
      await as(adminA).patch(url, { picture: 'pineapple' }).expect(400);
      await as(kitchenA).patch(url, { picture: 'burger' }).expect(403);
    });

    it('400 for an empty update or an unknown field', async () => {
      await as(adminA).patch(`/v1/brands/${a.brands[0].id}`, {}).expect(400);
      await as(adminA).patch(`/v1/brands/${a.brands[0].id}`, { tenantId: b.tenant.id }).expect(400);
    });

    it("AC-07: 404 when updating another tenant's brand, and it is unchanged", async () => {
      const target = b.brands[0];
      const res = await as(adminA).patch(`/v1/brands/${target.id}`, { name: 'Taken over' }).expect(404);
      expect(res.body).toEqual({ error: { code: 'not_found', message: 'Brand not found.' } });
      expect((await prisma.brand.findUniqueOrThrow({ where: { id: target.id } })).name).toBe('Beta Biryani');
    });
  });

  describe('locations (admin only)', () => {
    const newLocation = () => ({
      companyId: a.company.id,
      name: 'Alpha Second Kitchen',
      slug: `second-${randomUUID().slice(0, 6)}`,
      addressLine1: '2 Test Street',
      city: 'Testville',
      postcode: 'te1 2st',
    });

    it('creates a location with a normalised postcode and the default time zone', async () => {
      const res = await as(adminA).post('/v1/locations', newLocation()).expect(201);
      expect(res.body.data).toMatchObject({ postcode: 'TE1 2ST', timeZone: 'Europe/London', brandIds: [], isActive: true });
    });

    it('400 for an invalid postcode or time zone', async () => {
      const res = await as(adminA).post('/v1/locations', { ...newLocation(), postcode: '12345', timeZone: 'Mars/Base' }).expect(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['postcode', 'timeZone']);
    });

    it('403 for the kitchen role', async () => {
      await as(kitchenA).post('/v1/locations', newLocation()).expect(403);
      await as(kitchenA).put(`/v1/locations/${a.location.id}/brands`, { brandIds: [] }).expect(403);
    });

    it('updates own location; 404 for another tenant’s', async () => {
      const res = await as(adminA).patch(`/v1/locations/${a.location.id}`, { name: 'Alpha Main Kitchen' }).expect(200);
      expect(res.body.data.name).toBe('Alpha Main Kitchen');
      await as(adminA).patch(`/v1/locations/${b.location.id}`, { name: 'Taken over' }).expect(404);
      expect((await prisma.location.findUniqueOrThrow({ where: { id: b.location.id } })).name).toBe('beta Kitchen');
    });

    it('sets which brands trade at a location', async () => {
      const path = `/v1/locations/${a.location.id}/brands`;
      let res = await as(adminA).put(path, { brandIds: [a.brands[1].id] }).expect(200);
      expect(res.body.data.brandIds).toEqual([a.brands[1].id]);
      res = await as(adminA).put(path, { brandIds: [a.brands[0].id, a.brands[1].id] }).expect(200);
      expect(res.body.data.brandIds.sort()).toEqual([a.brands[0].id, a.brands[1].id].sort());
      const audit = await prisma.auditEvent.count({ where: { tenantId: a.tenant.id, action: 'location.brands_set' } });
      expect(audit).toBe(2);
    });

    it("AC-07: 404 when linking another tenant's brand or location, and nothing changes", async () => {
      await as(adminA).put(`/v1/locations/${a.location.id}/brands`, { brandIds: [b.brands[0].id] }).expect(404);
      await as(adminA).put(`/v1/locations/${b.location.id}/brands`, { brandIds: [] }).expect(404);
      expect(await prisma.brandLocation.count({ where: { locationId: a.location.id, brandId: b.brands[0].id } })).toBe(0);
      expect(await prisma.brandLocation.count({ where: { locationId: b.location.id, isActive: true } })).toBe(1);
    });
  });

  describe('database-level isolation', () => {
    it("refuses a brand that points at another tenant's company", async () => {
      await expect(
        prisma.brand.create({ data: { tenantId: a.tenant.id, companyId: b.company.id, slug: 'sneaky', name: 'Sneaky' } }),
      ).rejects.toThrow();
      expect(await prisma.brand.count({ where: { slug: 'sneaky' } })).toBe(0);
    });

    it("refuses linking a brand to another tenant's location", async () => {
      await expect(
        prisma.brandLocation.create({ data: { tenantId: a.tenant.id, brandId: a.brands[0].id, locationId: b.location.id } }),
      ).rejects.toThrow();
    });

    it("refuses an audit entry whose actor belongs to another tenant", async () => {
      const actorB = await prisma.staffUser.findFirstOrThrow({ where: { tenantId: b.tenant.id } });
      await expect(
        prisma.auditEvent.create({
          data: { tenantId: a.tenant.id, actorUserId: actorB.id, action: 'x', entityType: 'brand', entityId: a.brands[0].id },
        }),
      ).rejects.toThrow();
    });
  });
});
