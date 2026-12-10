import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createTenant, deleteTenant } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('public storefront (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant; // brands: Alpha Burgers [0] (with menu), Alpha Wings [1] (deactivated), Alpha Hidden [2] (unlinked)
  let b: Tenant;
  const get = (path: string) => request(app.getHttpServer()).get(path);
  const menuPath = (tenant: Tenant, brandSlug: string, locationSlug = 'main') =>
    `/v1/storefront/${tenant.tenant.slug}/locations/${locationSlug}/brands/${brandSlug}/menu`;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'alpha', ['Alpha Burgers', 'Alpha Wings', 'Alpha Hidden']);
    b = await createTenant(prisma, 'beta', ['Beta Biryani']);
    const tenantId = a.tenant.id;
    const [burgers, wings, hidden] = a.brands;

    await prisma.brand.update({ where: { id: wings.id }, data: { isActive: false } });
    await prisma.brandLocation.update({ where: { brandId_locationId: { brandId: hidden.id, locationId: a.location.id } }, data: { isActive: false } });
    await prisma.location.create({
      data: { tenantId, companyId: a.company.id, slug: 'closed', name: 'Closed Kitchen', addressLine1: '3 Test St', city: 'Testville', postcode: 'TE1 3ST', isActive: false },
    });

    const rate = await prisma.taxRate.create({ data: { tenantId, name: 'Standard', rateBps: 2000 } });
    const mains = await prisma.category.create({ data: { tenantId, brandId: burgers.id, name: 'Mains', sortOrder: 0 } });
    await prisma.category.create({ data: { tenantId, brandId: burgers.id, name: 'Empty', sortOrder: 1 } });
    const extras = await prisma.modifierGroup.create({ data: { tenantId, brandId: burgers.id, name: 'Extras', minSelect: 0, maxSelect: 2 } });
    await prisma.modifier.createMany({
      data: [
        { tenantId, groupId: extras.id, name: 'Bacon', priceDeltaPence: 150, sortOrder: 0 },
        { tenantId, groupId: extras.id, name: 'Out of stock topping', priceDeltaPence: 50, sortOrder: 1, isAvailable: false },
      ],
    });
    const product = { tenantId, brandId: burgers.id, categoryId: mains.id, taxRateId: rate.id };
    const smash = await prisma.product.create({ data: { ...product, name: 'Smash', pricePence: 895, allergens: ['milk', 'cereals_gluten'], sortOrder: 0 } });
    await prisma.product.create({ data: { ...product, name: 'Sold Out Special', pricePence: 1200, allergens: [], isAvailable: false, sortOrder: 1 } });
    await prisma.productModifierGroup.create({ data: { tenantId, productId: smash.id, groupId: extras.id } });
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  it('needs no sign-in, and lists only active locations with their active brands', async () => {
    const res = await get(`/v1/storefront/${a.tenant.slug}`).expect(200);
    expect(res.body.data).toEqual({
      name: a.tenant.name,
      locations: [
        {
          slug: 'main',
          name: 'alpha Kitchen',
          addressLine1: '1 Test Street',
          city: 'Testville',
          postcode: 'TE1 1ST',
          brands: [{ slug: 'alpha-burgers', name: 'Alpha Burgers', description: '', primaryColor: '#0a665a' }],
        },
      ],
    });
  });

  it('shows the menu: sold-out products listed, unavailable options and empty categories left out', async () => {
    const res = await get(menuPath(a, 'alpha-burgers')).expect(200);
    const { brand, categories } = res.body.data;
    expect(brand).toEqual({ slug: 'alpha-burgers', name: 'Alpha Burgers', description: '', primaryColor: '#0a665a' });
    expect(categories.map((c: { name: string }) => c.name)).toEqual(['Mains']);
    const [smash, soldOut] = categories[0].products;
    expect(smash).toMatchObject({ name: 'Smash', pricePence: 895, allergens: ['milk', 'cereals_gluten'], isAvailable: true });
    expect(smash.optionGroups).toEqual([
      { id: expect.any(String), name: 'Extras', minSelect: 0, maxSelect: 2, options: [{ id: expect.any(String), name: 'Bacon', priceDeltaPence: 150 }] },
    ]);
    expect(soldOut).toMatchObject({ name: 'Sold Out Special', isAvailable: false, allergens: [] });
  });

  it('leaks nothing internal', async () => {
    const body = JSON.stringify((await get(menuPath(a, 'alpha-burgers')).expect(200)).body);
    for (const field of ['tenantId', 'taxRateId', 'vatRateBps', 'sortOrder', 'brandId', 'isActive', 'companyId']) {
      expect(body).not.toContain(field);
    }
    expect(body).not.toContain(a.tenant.id);
  });

  it('404 for inactive or unlinked brands, inactive locations, unknown shops', async () => {
    const NOT_FOUND = { error: { code: 'not_found', message: 'Menu not found.' } };
    expect((await get(menuPath(a, 'alpha-wings')).expect(404)).body).toEqual(NOT_FOUND); // brand switched off
    expect((await get(menuPath(a, 'alpha-hidden')).expect(404)).body).toEqual(NOT_FOUND); // not trading here
    expect((await get(menuPath(a, 'alpha-burgers', 'closed')).expect(404)).body).toEqual(NOT_FOUND); // location off
    expect((await get('/v1/storefront/no-such-shop').expect(404)).body.error.message).toBe('Shop not found.');
  });

  it("AC-07: one shop's address can't reach another tenant's brand", async () => {
    await get(menuPath(a, 'beta-biryani')).expect(404);
    await get(menuPath(b, 'alpha-burgers')).expect(404);
    await get(menuPath(b, 'beta-biryani')).expect(200);
  });

  it('400 for malformed addresses', async () => {
    await get('/v1/storefront/Not_A_Slug').expect(400);
    await get(`/v1/storefront/${a.tenant.slug}/locations/main/brands/${'x'.repeat(61)}/menu`).expect(400);
  });

  it('staff routes stay protected', async () => {
    await get('/v1/brands').expect(401);
  });
});
