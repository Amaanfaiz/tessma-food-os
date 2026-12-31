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
  const ids: Record<string, string> = {};
  const get = (path: string) => request(app.getHttpServer()).get(path);
  const basketPath = (tenant: Tenant, locationSlug = 'main') => `/v1/storefront/${tenant.tenant.slug}/locations/${locationSlug}/basket`;
  const priceBasket = (tenant: Tenant, lines: unknown, locationSlug?: string) =>
    request(app.getHttpServer()).post(basketPath(tenant, locationSlug)).send({ lines });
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
    const [bacon, outOfStock] = await prisma.modifier.createManyAndReturn({
      data: [
        { tenantId, groupId: extras.id, name: 'Bacon', priceDeltaPence: 150, sortOrder: 0 },
        { tenantId, groupId: extras.id, name: 'Out of stock topping', priceDeltaPence: 50, sortOrder: 1, isAvailable: false },
      ],
    });
    const product = { tenantId, brandId: burgers.id, categoryId: mains.id, taxRateId: rate.id };
    const smash = await prisma.product.create({ data: { ...product, name: 'Smash', pricePence: 895, allergens: ['milk', 'cereals_gluten'], diets: ['halal'], spice: ['mild', 'hot'], picture: 'burger', photo: 'smash_burger', sortOrder: 0 } });
    const soldOut = await prisma.product.create({ data: { ...product, name: 'Sold Out Special', pricePence: 1200, allergens: [], isAvailable: false, sortOrder: 1 } });
    await prisma.productModifierGroup.create({ data: { tenantId, productId: smash.id, groupId: extras.id } });

    const wingsCat = await prisma.category.create({ data: { tenantId, brandId: wings.id, name: 'Wings' } });
    const wingsProduct = await prisma.product.create({
      data: { tenantId, brandId: wings.id, categoryId: wingsCat.id, taxRateId: rate.id, name: 'Wings', pricePence: 500, allergens: [] },
    });
    const hiddenCat = await prisma.category.create({ data: { tenantId, brandId: hidden.id, name: 'Hidden' } });
    const hiddenProduct = await prisma.product.create({
      data: { tenantId, brandId: hidden.id, categoryId: hiddenCat.id, taxRateId: rate.id, name: 'Hidden dish', pricePence: 700, allergens: [] },
    });
    ids.hidden = hiddenProduct.id;
    const bRate = await prisma.taxRate.create({ data: { tenantId: b.tenant.id, name: 'Standard', rateBps: 2000 } });
    const bCat = await prisma.category.create({ data: { tenantId: b.tenant.id, brandId: b.brands[0].id, name: 'Rice' } });
    const biryani = await prisma.product.create({
      data: { tenantId: b.tenant.id, brandId: b.brands[0].id, categoryId: bCat.id, taxRateId: bRate.id, name: 'Biryani', pricePence: 1100, allergens: [] },
    });
    Object.assign(ids, { smash: smash.id, soldOut: soldOut.id, bacon: bacon.id, outOfStock: outOfStock.id, wings: wingsProduct.id, biryani: biryani.id });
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
          delivery: 'none',
          ordersOff: null,
          timeZone: 'Europe/London',
          brands: [{ slug: 'alpha-burgers', name: 'Alpha Burgers', description: '', primaryColor: '#0a665a', picture: null, photo: null }],
        },
      ],
    });
  });

  it('shows the menu: sold-out products listed, unavailable options and empty categories left out', async () => {
    const res = await get(menuPath(a, 'alpha-burgers')).expect(200);
    const { brand, categories } = res.body.data;
    expect(brand).toEqual({ slug: 'alpha-burgers', name: 'Alpha Burgers', description: '', primaryColor: '#0a665a', picture: null, photo: null });
    expect(categories.map((c: { name: string }) => c.name)).toEqual(['Mains']);
    const [smash, soldOut] = categories[0].products;
    expect(smash).toMatchObject({ name: 'Smash', pricePence: 895, allergens: ['milk', 'cereals_gluten'], diets: ['halal'], spice: ['mild', 'hot'], picture: 'burger', photo: 'smash_burger', isAvailable: true });
    expect(smash.optionGroups).toEqual([
      { id: expect.any(String), name: 'Extras', minSelect: 0, maxSelect: 2, options: [{ id: expect.any(String), name: 'Bacon', priceDeltaPence: 150, allergens: [] }] },
    ]);
    expect(soldOut).toMatchObject({ name: 'Sold Out Special', isAvailable: false, allergens: [], picture: null, photo: null });
  });

  it('popular dishes: the most ordered first, only ids, and only what this kitchen can sell now', async () => {
    const path = `/v1/storefront/${a.tenant.slug}/locations/main/popular`;
    expect((await get(path).expect(200)).body).toEqual({ data: [] });
    const tenantId = a.tenant.id;
    const { categoryId, taxRateId, brandId } = await prisma.product.findUniqueOrThrow({ where: { id: ids.smash } });
    const fries = await prisma.product.create({ data: { tenantId, brandId, categoryId, taxRateId, name: 'Fries', pricePence: 300, allergens: [] } });
    const order = async (status: 'completed' | 'cancelled' | 'pending_payment', lines: [productId: string, quantity: number, brandId?: string][], daysAgo = 1) => {
      const made = await prisma.order.create({
        data: {
          tenantId,
          locationId: a.location.id,
          status,
          idempotencyKey: crypto.randomUUID(),
          requestHash: 'x',
          customerName: 'Test',
          customerPhone: '07700900123',
          collectionAt: new Date(),
          createdAt: new Date(Date.now() - daysAgo * 86_400_000),
          subtotalPence: 100,
          vatPence: 0,
          totalPence: 100,
        },
      });
      await prisma.orderLine.createMany({
        data: lines.map(([productId, quantity, lineBrand = brandId]) => ({ tenantId, orderId: made.id, productId, brandId: lineBrand, quantity, productName: 'x', unitPricePence: 100, vatRateBps: 0, lineTotalPence: 100 * quantity })),
      });
      return made;
    };
    const made = await Promise.all([
      order('completed', [[ids.smash, 1], [fries.id, 2], [ids.soldOut, 9]]),
      order('completed', [[ids.hidden, 9, a.brands[2].id], [ids.wings, 9, a.brands[1].id]]),
      order('cancelled', [[ids.smash, 9]]),
      order('pending_payment', [[ids.smash, 9]]),
      order('completed', [[ids.smash, 9]], 31),
    ]);
    expect((await get(path).expect(200)).body).toEqual({ data: [fries.id, ids.smash] });
    // Another shop sees nothing of it.
    expect((await get(`/v1/storefront/${b.tenant.slug}/locations/main/popular`).expect(200)).body).toEqual({ data: [] });
    await get(`/v1/storefront/${a.tenant.slug}/locations/closed/popular`).expect(404);
    await prisma.order.deleteMany({ where: { tenantId, id: { in: made.map((o) => o.id) } } });
    await prisma.product.delete({ where: { id: fries.id } });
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

  describe('basket pricing', () => {
    it('prices on the server: options × quantity, VAT included, nothing stored', async () => {
      const auditBefore = await prisma.auditEvent.count();
      const res = await priceBasket(a, [{ productId: ids.smash, optionIds: [ids.bacon], quantity: 2 }]).expect(200);
      expect(res.body.data).toEqual({
        lines: [
          {
            productId: ids.smash,
            name: 'Smash',
            brand: { slug: 'alpha-burgers', name: 'Alpha Burgers' },
            options: [{ id: ids.bacon, name: 'Bacon', priceDeltaPence: 150 }],
            optionIds: [ids.bacon],
            quantity: 2,
            unitPricePence: 1045,
            lineTotalPence: 2090,
            discountPence: 0,
            vatPence: 348,
            problem: null,
          },
        ],
        itemCount: 2,
        subtotalPence: 2090,
        discount: null,
        discountPence: 0,
        offer: null,
        points: null,
        delivery: null,
        pointsToEarn: 0,
        totalPence: 2090,
        vatPence: 348,
        canCheckout: true,
      });
      expect(await prisma.auditEvent.count()).toBe(auditBefore);
    });

    it('ignores any price the browser sends', async () => {
      const res = await priceBasket(a, [{ productId: ids.smash, optionIds: [], quantity: 1, unitPricePence: 1 }]).expect(200);
      expect(res.body.data.subtotalPence).toBe(895);
    });

    it('AC-05: sold-out products and unavailable options cannot be checked out', async () => {
      const res = await priceBasket(a, [
        { productId: ids.soldOut, optionIds: [], quantity: 1 },
        { productId: ids.smash, optionIds: [ids.outOfStock], quantity: 1 },
        { productId: ids.smash, optionIds: [], quantity: 1 },
      ]).expect(200);
      expect(res.body.data.lines.map((l: { problem: { code: string } | null }) => l.problem?.code ?? 'ok')).toEqual([
        'sold_out',
        'option_not_available',
        'ok',
      ]);
      expect(res.body.data).toMatchObject({ subtotalPence: 895, canCheckout: false });
    });

    it("AC-07: another tenant's product, a switched-off brand or an unknown id is 'not on the menu', with nothing leaked", async () => {
      const res = await priceBasket(a, [
        { productId: ids.biryani, optionIds: [], quantity: 1 },
        { productId: ids.wings, optionIds: [], quantity: 1 },
        { productId: ids.hidden, optionIds: [], quantity: 1 }, // same tenant, brand not trading at this kitchen
      ]).expect(200);
      expect(res.body.data.lines).toHaveLength(3);
      for (const line of res.body.data.lines) {
        expect(line).toMatchObject({ name: 'Item no longer on the menu', unitPricePence: 0, problem: { code: 'not_available' } });
      }
      expect(JSON.stringify(res.body)).not.toContain('Biryani');
      // and the other way round
      const back = await priceBasket(b, [{ productId: ids.smash, optionIds: [], quantity: 1 }]).expect(200);
      expect(back.body.data.lines[0].problem.code).toBe('not_available');
    });

    it('404 for an unknown or switched-off kitchen', async () => {
      await priceBasket(a, [], 'closed').expect(404);
      await priceBasket(a, [], 'nowhere').expect(404);
    });

    it('400 for malformed baskets', async () => {
      const line = { productId: ids.smash, optionIds: [], quantity: 1 };
      for (const bad of [
        [{ ...line, quantity: 0 }],
        [{ ...line, quantity: 21 }],
        [{ ...line, quantity: 1.5 }],
        [{ ...line, productId: 'not-a-uuid' }],
        [{ ...line, optionIds: [ids.bacon, ids.bacon] }],
        Array.from({ length: 51 }, () => line),
      ]) {
        const res = await priceBasket(a, bad).expect(400);
        expect(res.body.error.code).toBe('validation_failed');
      }
    });
  });
});
