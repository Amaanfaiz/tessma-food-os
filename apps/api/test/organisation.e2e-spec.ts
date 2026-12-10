import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';

/** A tenant with one company, one location and the given brands, all with fresh ids. */
async function createTenant(prisma: PrismaService, label: string, brandNames: string[]) {
  const suffix = randomUUID().slice(0, 8);
  const tenant = await prisma.tenant.create({ data: { slug: `${label}-${suffix}`, name: `${label} ${suffix}` } });
  const company = await prisma.company.create({
    data: { tenantId: tenant.id, name: `${label} Co`, legalName: `${label} Co Ltd (synthetic)` },
  });
  const location = await prisma.location.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      slug: 'main',
      name: `${label} Kitchen`,
      addressLine1: '1 Test Street',
      city: 'Testville',
      postcode: 'TE1 1ST',
    },
  });
  const brands = [];
  for (const name of brandNames) {
    const brand = await prisma.brand.create({
      data: { tenantId: tenant.id, companyId: company.id, slug: name.toLowerCase(), name },
    });
    await prisma.brandLocation.create({ data: { tenantId: tenant.id, brandId: brand.id, locationId: location.id } });
    brands.push(brand);
  }
  return { tenant, company, location, brands };
}

describe('organisation endpoints and tenant isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Awaited<ReturnType<typeof createTenant>>;
  let b: Awaited<ReturnType<typeof createTenant>>;

  const get = (path: string, tenantId?: string) => {
    const req = request(app.getHttpServer()).get(path);
    return tenantId ? req.set('X-Tenant-Id', tenantId) : req;
  };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'alpha', ['Alpha Burgers', 'Alpha Wings']);
    b = await createTenant(prisma, 'beta', ['Beta Biryani']);
  });

  afterAll(async () => {
    for (const t of [a, b]) {
      if (!t) continue;
      await prisma.brandLocation.deleteMany({ where: { tenantId: t.tenant.id } });
      await prisma.brand.deleteMany({ where: { tenantId: t.tenant.id } });
      await prisma.location.deleteMany({ where: { tenantId: t.tenant.id } });
      await prisma.company.deleteMany({ where: { tenantId: t.tenant.id } });
      await prisma.tenant.delete({ where: { id: t.tenant.id } });
    }
    await app.close();
  });

  describe('tenant resolution', () => {
    it('400 tenant_required without the header', async () => {
      const res = await get('/v1/brands').expect(400);
      expect(res.body.error.code).toBe('tenant_required');
    });

    it('400 tenant_required when the header is not a UUID', async () => {
      const res = await get('/v1/brands', 'not-a-uuid').expect(400);
      expect(res.body.error.code).toBe('tenant_required');
    });

    it('404 tenant_not_found for an unknown tenant', async () => {
      const res = await get('/v1/brands', randomUUID()).expect(404);
      expect(res.body.error.code).toBe('tenant_not_found');
    });
  });

  describe('brands', () => {
    it("lists only the caller's own brands", async () => {
      const res = await get('/v1/brands', a.tenant.id).expect(200);
      expect(res.body.data.map((x: { name: string }) => x.name)).toEqual(['Alpha Burgers', 'Alpha Wings']);
      expect(res.body.data[0]).not.toHaveProperty('tenantId');
    });

    it('returns one of its own brands', async () => {
      const res = await get(`/v1/brands/${a.brands[0].id}`, a.tenant.id).expect(200);
      expect(res.body.data).toMatchObject({ id: a.brands[0].id, name: 'Alpha Burgers', isActive: true });
    });

    it("AC-07: another tenant's brand is 404, indistinguishable from a missing one", async () => {
      const other = await get(`/v1/brands/${b.brands[0].id}`, a.tenant.id).expect(404);
      const missing = await get(`/v1/brands/${randomUUID()}`, a.tenant.id).expect(404);
      expect(other.body).toEqual(missing.body);
      expect(other.body).toEqual({ error: { code: 'not_found', message: 'Brand not found.' } });
    });

    it('400 validation_failed with field details for a malformed id', async () => {
      const res = await get('/v1/brands/123', a.tenant.id).expect(400);
      expect(res.body.error.code).toBe('validation_failed');
      expect(res.body.error.details).toEqual([{ path: '', message: 'Must be a UUID.' }]);
    });
  });

  describe('locations', () => {
    it('lists own locations with the brands trading there', async () => {
      const res = await get('/v1/locations', b.tenant.id).expect(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ name: 'beta Kitchen', brandIds: [b.brands[0].id] });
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
  });
});
