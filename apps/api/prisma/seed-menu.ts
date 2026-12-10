/**
 * SYNTHETIC demo menus for the four placeholder brands: invented dishes, prices and allergens,
 * for the prototype only. A brand's menu is created only if it has no categories yet, so the seed
 * never overwrites changes made in the admin screens.
 */
import type { Allergen } from '../src/generated/prisma/enums.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';

type Option = [name: string, priceDeltaPence: number];
type Group = { key: string; name: string; min: number; max: number; options: Option[] };
type Dish = { name: string; description: string; pricePence: number; allergens: Allergen[]; groups?: string[]; zeroRated?: boolean };
type BrandMenu = { brandId: string; groups: Group[]; categories: { name: string; dishes: Dish[] }[] };

export const TAX_RATES = {
  standard: { id: '00000000-0000-7000-8000-000000000501', name: 'Standard rate', rateBps: 2000 },
  zero: { id: '00000000-0000-7000-8000-000000000502', name: 'Zero rate', rateBps: 0 },
};

const SIZE: Group = { key: 'size', name: 'Choose a size', min: 1, max: 1, options: [['Regular', 0], ['Large', 200]] };

const MENUS: BrandMenu[] = [
  {
    brandId: '00000000-0000-7000-8000-000000000301', // BUNMOB
    groups: [{ key: 'extras', name: 'Extras', min: 0, max: 3, options: [['Extra cheese', 80], ['Bacon', 150], ['Jalapeños', 60]] }],
    categories: [
      {
        name: 'Burgers',
        dishes: [
          { name: 'Double Smash Burger', description: 'Two smashed patties, cheese, pickles, house sauce.', pricePence: 895, allergens: ['cereals_gluten', 'milk', 'mustard', 'sesame'], groups: ['extras'] },
          { name: 'Classic Smash Burger', description: 'One smashed patty, cheese, onions.', pricePence: 695, allergens: ['cereals_gluten', 'milk', 'sesame'], groups: ['extras'] },
        ],
      },
      {
        name: 'Sides',
        dishes: [
          { name: 'Skin-on Fries', description: 'Sea salt.', pricePence: 295, allergens: [] },
          { name: 'Loaded Fries', description: 'Cheese sauce, crispy onions.', pricePence: 495, allergens: ['milk', 'cereals_gluten'] },
        ],
      },
    ],
  },
  {
    brandId: '00000000-0000-7000-8000-000000000302', // CHICKWAVE
    groups: [{ key: 'dip', name: 'Choose a dip', min: 1, max: 1, options: [['Garlic mayo', 0], ['Hot honey', 0], ['Smoky BBQ', 0]] }],
    categories: [
      {
        name: 'Chicken',
        dishes: [
          { name: '6 Crispy Wings', description: 'Buttermilk-fried wings.', pricePence: 650, allergens: ['cereals_gluten', 'milk', 'eggs'], groups: ['dip'] },
          { name: 'Grilled Thigh Box', description: 'Peri-spiced thighs, rice, slaw.', pricePence: 895, allergens: ['eggs', 'mustard'], groups: ['dip'] },
        ],
      },
    ],
  },
  {
    brandId: '00000000-0000-7000-8000-000000000303', // BIRYANISM
    groups: [SIZE],
    categories: [
      {
        name: 'Biryani',
        dishes: [
          { name: 'Chicken Dum Biryani', description: 'Basmati layered with spiced chicken, sealed and slow-cooked.', pricePence: 1095, allergens: ['milk', 'tree_nuts'], groups: ['size'] },
          { name: 'Vegetable Biryani', description: 'Seasonal vegetables, saffron rice, fried onions.', pricePence: 895, allergens: ['milk'], groups: ['size'] },
        ],
      },
      {
        name: 'Sides',
        dishes: [{ name: 'Cucumber Raita', description: 'Yoghurt, cucumber, mint.', pricePence: 250, allergens: ['milk'] }],
      },
    ],
  },
  {
    brandId: '00000000-0000-7000-8000-000000000304', // BCH
    groups: [SIZE],
    categories: [
      {
        name: 'Combos',
        dishes: [
          { name: 'Biryani + Crispy Chicken', description: 'Half biryani, three crispy strips.', pricePence: 1195, allergens: ['cereals_gluten', 'milk', 'eggs'], groups: ['size'] },
        ],
      },
      {
        name: 'Drinks',
        dishes: [{ name: 'Still Water 500ml', description: 'Bottled.', pricePence: 120, allergens: [], zeroRated: true }],
      },
    ],
  },
];

export async function seedMenus(prisma: PrismaClient, tenantId: string): Promise<void> {
  for (const rate of Object.values(TAX_RATES)) {
    await prisma.taxRate.upsert({ where: { id: rate.id }, update: {}, create: { ...rate, tenantId } });
  }
  let created = 0;
  for (const menu of MENUS) {
    const { brandId } = menu;
    if ((await prisma.category.count({ where: { tenantId, brandId } })) > 0) continue;
    await prisma.$transaction(async (tx) => {
      const groupIds = new Map<string, string>();
      for (const [g, group] of menu.groups.entries()) {
        const row = await tx.modifierGroup.create({
          data: { tenantId, brandId, name: group.name, minSelect: group.min, maxSelect: group.max, sortOrder: g },
        });
        await tx.modifier.createMany({
          data: group.options.map(([name, priceDeltaPence], i) => ({ tenantId, groupId: row.id, name, priceDeltaPence, sortOrder: i })),
        });
        groupIds.set(group.key, row.id);
      }
      for (const [c, category] of menu.categories.entries()) {
        const cat = await tx.category.create({ data: { tenantId, brandId, name: category.name, sortOrder: c } });
        for (const [d, dish] of category.dishes.entries()) {
          const product = await tx.product.create({
            data: {
              tenantId,
              brandId,
              categoryId: cat.id,
              name: dish.name,
              description: dish.description,
              pricePence: dish.pricePence,
              allergens: dish.allergens,
              taxRateId: dish.zeroRated ? TAX_RATES.zero.id : TAX_RATES.standard.id,
              sortOrder: d,
            },
          });
          for (const [i, key] of (dish.groups ?? []).entries()) {
            await tx.productModifierGroup.create({ data: { tenantId, productId: product.id, groupId: groupIds.get(key)!, sortOrder: i } });
          }
        }
      }
    });
    created += 1;
  }
  console.log(`Menus: ${created} brand menu(s) created, ${MENUS.length - created} left as they were.`);
}
