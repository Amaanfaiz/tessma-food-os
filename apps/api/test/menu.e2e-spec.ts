import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn } from './fixtures.js';

type Tenant = Awaited<ReturnType<typeof createTenant>>;

describe('menu catalogue: roles, brand boundaries and tenant isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: Tenant; // brands: Alpha Burgers [0], Alpha Wings [1]
  let b: Tenant;
  let adminA: string;
  let kitchenA: string;
  let adminB: string;
  /** Records created in tenant A / B for the tests below. */
  let rateA: string;
  let rateB: string;
  let burgersCat: string;
  let wingsCat: string;
  let extrasGroup: string;
  let wingsGroup: string;

  const as = (token: string) => {
    const server = app.getHttpServer();
    const auth = (req: request.Test) => req.set('Authorization', `Bearer ${token}`);
    return {
      get: (path: string) => auth(request(server).get(path)),
      post: (path: string, body: object) => auth(request(server).post(path)).send(body),
      patch: (path: string, body: object) => auth(request(server).patch(path)).send(body),
    };
  };
  const detailPaths = (res: request.Response) => res.body.error.details.map((d: { path: string }) => d.path).sort();

  const product = (overrides: object = {}) => ({
    categoryId: burgersCat,
    name: 'Test Burger',
    pricePence: 895,
    taxRateId: rateA,
    allergens: ['cereals_gluten', 'milk'],
    allergensConfirmed: true,
    ...overrides,
  });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    a = await createTenant(prisma, 'alpha', ['Alpha Burgers', 'Alpha Wings']);
    b = await createTenant(prisma, 'beta', ['Beta Biryani']);
    adminA = await signIn(app, await createStaff(prisma, a.tenant.id, 'admin'));
    kitchenA = await signIn(app, await createStaff(prisma, a.tenant.id, 'kitchen'));
    adminB = await signIn(app, await createStaff(prisma, b.tenant.id, 'admin'));

    rateA = (await as(adminA).post('/v1/tax-rates', { name: 'Standard rate', rateBps: 2000 }).expect(201)).body.data.id;
    rateB = (await as(adminB).post('/v1/tax-rates', { name: 'Standard rate', rateBps: 2000 }).expect(201)).body.data.id;
    burgersCat = (await as(adminA).post(`/v1/brands/${a.brands[0].id}/categories`, { name: 'Burgers' }).expect(201)).body.data.id;
    wingsCat = (await as(adminA).post(`/v1/brands/${a.brands[1].id}/categories`, { name: 'Wings' }).expect(201)).body.data.id;
    extrasGroup = (
      await as(adminA)
        .post(`/v1/brands/${a.brands[0].id}/modifier-groups`, {
          name: 'Extras',
          minSelect: 0,
          maxSelect: 2,
          modifiers: [{ name: 'Bacon', priceDeltaPence: 150 }, { name: 'Extra cheese', priceDeltaPence: 80 }],
        })
        .expect(201)
    ).body.data.id;
    wingsGroup = (await as(adminA).post(`/v1/brands/${a.brands[1].id}/modifier-groups`, { name: 'Dips' }).expect(201)).body.data.id;
  });

  afterAll(async () => {
    for (const t of [a, b]) if (t) await deleteTenant(prisma, t.tenant.id);
    await app.close();
  });

  describe('tax rates', () => {
    it('lists only own rates; any role can read', async () => {
      const res = await as(kitchenA).get('/v1/tax-rates').expect(200);
      expect(res.body.data).toEqual([{ id: rateA, name: 'Standard rate', rateBps: 2000, isActive: true }]);
    });

    it('409 for a duplicate name, 400 above 100%, 403 for kitchen', async () => {
      expect((await as(adminA).post('/v1/tax-rates', { name: 'Standard rate', rateBps: 500 }).expect(409)).body.error.code).toBe('conflict');
      await as(adminA).post('/v1/tax-rates', { name: 'Silly', rateBps: 10_001 }).expect(400);
      await as(kitchenA).post('/v1/tax-rates', { name: 'Zero rate', rateBps: 0 }).expect(403);
    });
  });

  describe('products', () => {
    it('creates a product with confirmed allergens, its rate and option groups; records who did it', async () => {
      const res = await as(adminA).post(`/v1/brands/${a.brands[0].id}/products`, product({ modifierGroupIds: [extrasGroup] })).expect(201);
      expect(res.body.data).toMatchObject({
        brandId: a.brands[0].id,
        categoryId: burgersCat,
        pricePence: 895,
        taxRateId: rateA,
        vatRateBps: 2000,
        allergens: ['cereals_gluten', 'milk'],
        isAvailable: true,
        modifierGroupIds: [extrasGroup],
      });
      const audit = await prisma.auditEvent.findFirst({ where: { tenantId: a.tenant.id, action: 'product.created', entityId: res.body.data.id } });
      expect(audit?.changes).toMatchObject({ allergens: ['cereals_gluten', 'milk'], allergensConfirmed: true });
    });

    it('rule 7: allergens are never defaulted; they must be listed and confirmed', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      const { allergens: _a, ...noAllergens } = product();
      expect(detailPaths(await as(adminA).post(path, noAllergens).expect(400))).toEqual(['allergens']);
      expect(detailPaths(await as(adminA).post(path, product({ allergensConfirmed: false })).expect(400))).toEqual(['allergensConfirmed']);
      expect(detailPaths(await as(adminA).post(path, product({ allergens: ['milk', 'milk'] })).expect(400))).toEqual(['allergens']);
      expect(detailPaths(await as(adminA).post(path, product({ allergens: ['milk', 'pineapple'] })).expect(400))).toEqual(['allergens.1']);
      // "None" is allowed, but only as an explicit, confirmed empty list.
      await as(adminA).post(path, product({ name: 'Plain Fries', allergens: [] })).expect(201);
    });

    it('money is whole, non-negative pence', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      for (const pricePence of [8.95, -1, '895', 100_001]) {
        expect(detailPaths(await as(adminA).post(path, product({ pricePence })).expect(400))).toEqual(['pricePence']);
      }
    });

    it("404 for another brand's category or option group, or another tenant's tax rate", async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      expect((await as(adminA).post(path, product({ categoryId: wingsCat })).expect(404)).body.error.message).toBe('Category not found.');
      expect((await as(adminA).post(path, product({ modifierGroupIds: [wingsGroup] })).expect(404)).body.error.message).toBe(
        'Option group not found.',
      );
      expect((await as(adminA).post(path, product({ taxRateId: rateB })).expect(404)).body.error.message).toBe('Tax rate not found.');
    });

    it('403 for kitchen, and nothing is created', async () => {
      await as(kitchenA).post(`/v1/brands/${a.brands[0].id}/products`, product({ name: 'Kitchen Burger' })).expect(403);
      expect(await prisma.product.count({ where: { name: 'Kitchen Burger' } })).toBe(0);
    });

    it('AC-05 groundwork: an admin can switch availability off and on', async () => {
      const id = (await as(adminA).post(`/v1/brands/${a.brands[0].id}/products`, product({ name: 'Toggle Burger' })).expect(201)).body.data.id;
      expect((await as(adminA).patch(`/v1/products/${id}`, { isAvailable: false }).expect(200)).body.data.isAvailable).toBe(false);
      await as(kitchenA).patch(`/v1/products/${id}`, { isAvailable: true }).expect(403);
      expect((await as(kitchenA).get(`/v1/products/${id}`).expect(200)).body.data.isAvailable).toBe(false);
    });

    it('changing allergens needs confirmation; other fields do not', async () => {
      const id = (await as(adminA).post(`/v1/brands/${a.brands[0].id}/products`, product({ name: 'Allergen Burger' })).expect(201)).body.data.id;
      await as(adminA).patch(`/v1/products/${id}`, { allergens: ['milk'] }).expect(400);
      const res = await as(adminA).patch(`/v1/products/${id}`, { allergens: ['milk'], allergensConfirmed: true, pricePence: 995 }).expect(200);
      expect(res.body.data).toMatchObject({ allergens: ['milk'], pricePence: 995 });
      await as(adminA).patch(`/v1/products/${id}`, { modifierGroupIds: [] }).expect(200);
      await as(adminA).patch(`/v1/products/${id}`, { allergensConfirmed: true }).expect(400); // nothing to change
    });

    it('diets and spice: nothing is confirmed by itself, vegan includes vegetarian, and only an admin says so', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      const created = (await as(adminA).post(path, product({ name: 'Diet Burger', allergens: [] })).expect(201)).body.data;
      expect(created).toMatchObject({ diets: [], spice: [] });
      const url = `/v1/products/${created.id}`;
      const vegan = await as(adminA).patch(url, { diets: ['vegan', 'halal'], spice: ['mild', 'hot'] }).expect(200);
      expect(vegan.body.data.diets).toEqual(['vegetarian', 'vegan', 'halal']);
      expect(vegan.body.data.spice).toEqual(['mild', 'hot']);
      expect(detailPaths(await as(adminA).patch(url, { diets: ['keto'] }).expect(400))).toEqual(['diets.0']);
      expect(detailPaths(await as(adminA).patch(url, { spice: ['hot', 'hot'] }).expect(400))).toEqual(['spice']);
      await as(kitchenA).patch(url, { diets: [] }).expect(403);
      await as(adminB).patch(url, { diets: [] }).expect(404);
      expect((await as(adminA).patch(url, { diets: [], spice: [] }).expect(200)).body.data).toMatchObject({ diets: [], spice: [] });
    });

    it('a diet can never contradict the allergens, whichever of the two is changed', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      expect(detailPaths(await as(adminA).post(path, product({ diets: ['vegan'] })).expect(400))).toEqual(['diets']); // contains milk
      expect(detailPaths(await as(adminA).post(path, product({ diets: ['vegetarian'], allergens: ['fish'] })).expect(400))).toEqual(['diets']);
      const { id } = (await as(adminA).post(path, product({ name: 'Plain Salad', allergens: [], diets: ['vegan'] })).expect(201)).body.data;
      const res = await as(adminA).patch(`/v1/products/${id}`, { allergens: ['milk'], allergensConfirmed: true }).expect(400);
      expect(res.body.error.details[0].message).toContain('milk');
      const both = await as(adminA).patch(`/v1/products/${id}`, { allergens: ['milk'], allergensConfirmed: true, diets: ['vegetarian'] }).expect(200);
      expect(both.body.data).toMatchObject({ allergens: ['milk'], diets: ['vegetarian'] });
      // Also when something else than the menu page writes it.
      await expect(prisma.product.update({ where: { id }, data: { diets: ['vegetarian', 'vegan'] } })).rejects.toThrow();
      await expect(prisma.product.update({ where: { id }, data: { diets: ['vegan'], allergens: [] } })).rejects.toThrow();
    });

    it('a drawing can be chosen, changed and taken away; only known ones, and only by an admin', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      const created = (await as(adminA).post(path, product({ name: 'Drawn Burger', picture: 'burger' })).expect(201)).body.data;
      expect(created.picture).toBe('burger');
      const url = `/v1/products/${created.id}`;
      expect((await as(adminA).patch(url, { picture: 'wrap' }).expect(200)).body.data.picture).toBe('wrap');
      expect((await as(adminA).patch(url, { pricePence: 900 }).expect(200)).body.data.picture).toBe('wrap');
      expect(detailPaths(await as(adminA).patch(url, { picture: '../secret' }).expect(400))).toEqual(['picture']);
      await as(kitchenA).patch(url, { picture: 'fries' }).expect(403);
      expect((await as(adminA).patch(url, { picture: null }).expect(200)).body.data.picture).toBeNull();
      expect((await as(adminA).post(path, product({ name: 'No Drawing' })).expect(201)).body.data.picture).toBeNull();
    });

    it('a photo can be chosen, changed and taken away; only known ones, and only by an admin', async () => {
      const path = `/v1/brands/${a.brands[0].id}/products`;
      const created = (await as(adminA).post(path, product({ name: 'Photo Burger', photo: 'smash_burger' })).expect(201)).body.data;
      expect(created.photo).toBe('smash_burger');
      const url = `/v1/products/${created.id}`;
      expect((await as(adminA).patch(url, { pricePence: 900 }).expect(200)).body.data.photo).toBe('smash_burger');
      expect(detailPaths(await as(adminA).patch(url, { photo: 'https://example.com/a.jpg' }).expect(400))).toEqual(['photo']);
      await as(kitchenA).patch(url, { photo: 'noodles' }).expect(403);
      expect((await as(adminA).patch(url, { photo: null }).expect(200)).body.data.photo).toBeNull();
    });

    it("AC-07: another tenant's product is 404 to read and to change, and it is unchanged", async () => {
      const rateId = rateB;
      const catB = (await as(adminB).post(`/v1/brands/${b.brands[0].id}/categories`, { name: 'Biryani' }).expect(201)).body.data.id;
      const id = (
        await as(adminB)
          .post(`/v1/brands/${b.brands[0].id}/products`, { ...product(), categoryId: catB, taxRateId: rateId, name: 'Beta Biryani' })
          .expect(201)
      ).body.data.id;
      await as(adminA).get(`/v1/products/${id}`).expect(404);
      await as(adminA).patch(`/v1/products/${id}`, { pricePence: 1 }).expect(404);
      await as(adminA).post(`/v1/brands/${b.brands[0].id}/products`, product()).expect(404);
      expect((await prisma.product.findUniqueOrThrow({ where: { id } })).pricePence).toBe(895);
    });
  });

  describe('categories and option groups', () => {
    it("404 for another tenant's brand, category, group or option", async () => {
      const groupB = (await as(adminB).post(`/v1/brands/${b.brands[0].id}/modifier-groups`, { name: 'Sides', modifiers: [{ name: 'Raita' }] }).expect(201))
        .body.data;
      await as(adminA).post(`/v1/brands/${b.brands[0].id}/categories`, { name: 'Sneaky' }).expect(404);
      await as(adminA).patch(`/v1/categories/${randomUUID()}`, { name: 'x' }).expect(404);
      await as(adminA).patch(`/v1/modifier-groups/${groupB.id}`, { name: 'x' }).expect(404);
      await as(adminA).post(`/v1/modifier-groups/${groupB.id}/modifiers`, { name: 'x' }).expect(404);
      await as(adminA).patch(`/v1/modifiers/${groupB.modifiers[0].id}`, { isAvailable: false }).expect(404);
      await as(adminA).get(`/v1/brands/${b.brands[0].id}/menu`).expect(404);
    });

    it('keeps minimum ≤ maximum, on create and when one side changes', async () => {
      const path = `/v1/brands/${a.brands[0].id}/modifier-groups`;
      expect(detailPaths(await as(adminA).post(path, { name: 'Bad', minSelect: 3, maxSelect: 1 }).expect(400))).toEqual(['minSelect']);
      // existing Extras group is 0..2: raising only the minimum above 2 must fail
      expect(detailPaths(await as(adminA).patch(`/v1/modifier-groups/${extrasGroup}`, { minSelect: 3 }).expect(400))).toEqual(['minSelect']);
      await as(adminA).patch(`/v1/modifier-groups/${extrasGroup}`, { minSelect: 1, maxSelect: 3 }).expect(200);
    });

    it('adds options and switches one off', async () => {
      const added = (await as(adminA).post(`/v1/modifier-groups/${extrasGroup}/modifiers`, { name: 'Jalapeños', priceDeltaPence: 60 }).expect(201)).body.data;
      expect(added).toMatchObject({ name: 'Jalapeños', priceDeltaPence: 60, isAvailable: true });
      expect((await as(adminA).patch(`/v1/modifiers/${added.id}`, { isAvailable: false }).expect(200)).body.data.isAvailable).toBe(false);
      await as(kitchenA).patch(`/v1/modifiers/${added.id}`, { isAvailable: true }).expect(403);
    });
  });

  it('an option has allergens of its own, and a new list must be confirmed', async () => {
    const path = `/v1/modifier-groups/${wingsGroup}/modifiers`;
    const dip = { name: 'Garlic mayo', allergens: ['eggs', 'mustard'] };
    expect(detailPaths(await as(adminA).post(path, dip).expect(400))).toEqual(['allergensConfirmed']);
    expect(detailPaths(await as(adminA).post(path, { ...dip, allergens: ['garlic'], allergensConfirmed: true }).expect(400))).toEqual(['allergens.0']);
    const { id, allergens } = (await as(adminA).post(path, { ...dip, allergensConfirmed: true }).expect(201)).body.data;
    expect(allergens).toEqual(['eggs', 'mustard']);
    expect(detailPaths(await as(adminA).patch(`/v1/modifiers/${id}`, { allergens: [] }).expect(400))).toEqual(['allergensConfirmed']);
    await as(adminA).patch(`/v1/modifiers/${id}`, { allergensConfirmed: true }).expect(400); // nothing to change
    expect((await as(adminA).patch(`/v1/modifiers/${id}`, { priceDeltaPence: 50 }).expect(200)).body.data.allergens).toEqual(['eggs', 'mustard']);
    expect((await as(adminA).patch(`/v1/modifiers/${id}`, { allergens: ['eggs'], allergensConfirmed: true }).expect(200)).body.data.allergens).toEqual(['eggs']);
    const group = { name: 'More dips', modifiers: [{ name: 'Tahini', allergens: ['sesame'] }] };
    await as(adminA).post(`/v1/brands/${a.brands[1].id}/modifier-groups`, group).expect(400);
  });

  describe('GET /v1/brands/:brandId/menu', () => {
    it("returns only that brand's categories, products and option groups, for any role", async () => {
      const res = await as(kitchenA).get(`/v1/brands/${a.brands[0].id}/menu`).expect(200);
      const menu = res.body.data;
      expect(menu.categories.map((c: { name: string }) => c.name)).toEqual(['Burgers']);
      expect(menu.categories[0].products.every((p: { brandId: string }) => p.brandId === a.brands[0].id)).toBe(true);
      expect(menu.modifierGroups.map((g: { name: string }) => g.name)).toEqual(['Extras']);
      expect(menu.modifierGroups[0].modifiers.map((m: { name: string }) => m.name)).toEqual(['Bacon', 'Extra cheese', 'Jalapeños']);
    });
  });

  describe('database checks (even if the API were bypassed)', () => {
    it('refuses negative prices, impossible selections and rates over 100%', async () => {
      const base = { tenantId: a.tenant.id, brandId: a.brands[0].id };
      await expect(
        prisma.product.create({ data: { ...base, categoryId: burgersCat, taxRateId: rateA, name: 'Neg', pricePence: -1 } }),
      ).rejects.toThrow();
      await expect(prisma.modifierGroup.create({ data: { ...base, name: 'Bad', minSelect: 2, maxSelect: 1 } })).rejects.toThrow();
      await expect(prisma.taxRate.create({ data: { tenantId: a.tenant.id, name: 'Too much', rateBps: 10_001 } })).rejects.toThrow();
    });

    it("refuses a product that uses another tenant's tax rate", async () => {
      await expect(
        prisma.product.create({
          data: { tenantId: a.tenant.id, brandId: a.brands[0].id, categoryId: burgersCat, taxRateId: rateB, name: 'Cross', pricePence: 1 },
        }),
      ).rejects.toThrow();
    });
  });
});
