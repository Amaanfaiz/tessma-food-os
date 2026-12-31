/**
 * SYNTHETIC extras that make the demo look like a real group: more kitchens, more brands and fuller menus, in three
 * sets (the others are in seed-more.ts and seed-menu-more.ts). Every name, address, dish, price and allergen is invented. Each set runs once:
 * when the first of its kitchens (or of its dishes, if it has no kitchens) exists nothing is touched, so changes made in the admin screens survive a re-seed.
 */
import type { Allergen } from '../src/generated/prisma/enums.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { TAX_RATES } from './seed-menu.js';
import { MORE } from './seed-more.js';
import { MORE_DISHES } from './seed-menu-more.js';
import { BRAND_PHOTOS, BRAND_PICTURES, photoOf, pictureOf } from './seed-pictures.js';

type Group = { name: string; min: number; max: number; options: [name: string, priceDeltaPence: number][] };
type Dish = [name: string, description: string, pricePence: number, allergens: Allergen[], groups?: string[]];
/** Categories and groups with the name of an existing one are added to; dishes that exist are left alone. */
type Menu = { brand: string; groups: Group[]; categories: Record<string, Dish[]> };
type Kitchen = {
  slug: string;
  name: string;
  address: [line1: string, city: string, postcode: string];
  brands: string[];
  leadMinutes: number;
  /** Hours per ISO weekday, 1 = Monday. A missing day is closed. */
  hours: Record<number, [opens: number, closes: number]>;
  areas: { name: string; codes: string[]; feePence: number; minOrderPence: number; minMinutes: number; maxMinutes: number }[];
};
export type Extras = {
  label: string;
  brands: { id: string; slug: string; name: string; description: string; primaryColor: string }[];
  kitchens: Kitchen[];
  menus: Menu[];
  /** Kitchens from before that sell these brands too. */
  alsoAt: Record<string, string[]>;
};

const BRANDS: Extras['brands'] = [
  { id: '00000000-0000-7000-8000-000000000305', slug: 'dough-parade', name: 'Dough Parade', description: 'Stone-baked pizzas and garlic bread.', primaryColor: '#4d6b1f' },
  { id: '00000000-0000-7000-8000-000000000306', slug: 'noodle-harbour', name: 'Noodle Harbour', description: 'Wok noodles, rice bowls and dumplings.', primaryColor: '#1e4f8a' },
  { id: '00000000-0000-7000-8000-000000000307', slug: 'sugar-lane', name: 'Sugar Lane', description: 'Warm desserts, waffles and thick shakes.', primaryColor: '#a62b68' },
];

const KITCHENS: Kitchen[] = [
  {
    slug: 'riverside',
    name: 'Riverside Kitchen',
    address: ['2 Example Street', 'Sale', 'M33 0ZZ'],
    brands: ['bunmob', 'chickwave', 'dough-parade', 'sugar-lane'],
    leadMinutes: 25,
    hours: { 1: [12, 22], 2: [12, 22], 3: [12, 22], 4: [12, 22], 5: [12, 23], 6: [12, 23], 7: [12, 22] },
    areas: [
      { name: 'Close by', codes: ['M33'], feePence: 149, minOrderPence: 1000, minMinutes: 25, maxMinutes: 40 },
      { name: 'Next towns', codes: ['M21', 'M32', 'WA15'], feePence: 299, minOrderPence: 1500, minMinutes: 40, maxMinutes: 55 },
    ],
  },
  {
    slug: 'station-road',
    name: 'Station Road Kitchen',
    address: ['3 Example Street', 'Stockport', 'SK1 0ZZ'],
    brands: ['biryanism', 'dough-parade', 'noodle-harbour', 'sugar-lane'],
    leadMinutes: 20,
    hours: { 2: [16, 22], 3: [16, 22], 4: [16, 22], 5: [12, 23], 6: [12, 23], 7: [12, 21] },
    areas: [{ name: 'Town centre', codes: ['SK1', 'SK2', 'SK3', 'SK4'], feePence: 249, minOrderPence: 1400, minMinutes: 30, maxMinutes: 50 }],
  },
];

/** Which menu categories each station cooks, in every kitchen that sells them. A missing station is created. */
const STATIONS: Record<string, [brand: string, categories: string[]][]> = {
  Grill: [
    ['bunmob', ['Burgers']],
    ['casa-cactus', ['Tacos', 'Burritos and bowls', 'Plates', 'Sides']],
    ['ember-and-skewer', ['From the grill', 'Wraps', 'Small plates']],
  ],
  Fryer: [
    ['bunmob', ['Sides']],
    ['chickwave', ['Chicken', 'Burgers and wraps', 'Sides']],
  ],
  Rice: [
    ['biryanism', ['Biryani', 'Curries']],
    ['bch', ['Combos', 'Family boxes', 'Sides']],
  ],
  Oven: [
    ['dough-parade', ['Pizzas', 'Sides', 'Pasta']],
    ['biryanism', ['Breads']],
  ],
  Wok: [['noodle-harbour', ['Noodles', 'Rice bowls', 'Small plates', 'Soups and curries']]],
  Cold: [
    ['bunmob', ['Drinks']],
    ['chickwave', ['Drinks']],
    ['biryanism', ['Sides', 'Drinks', 'Desserts']],
    ['bch', ['Drinks', 'Desserts']],
    ['dough-parade', ['Dips and drinks', 'Desserts']],
    ['noodle-harbour', ['Drinks']],
    ['sugar-lane', ['Warm desserts', 'Waffles', 'Shakes', 'Cakes and bakes', 'Pancakes and sundaes', 'Hot and iced drinks']],
    ['casa-cactus', ['Drinks']],
    ['ember-and-skewer', ['Desserts', 'Drinks']],
    ['leaf-and-grain', ['Salads', 'Bowls', 'Toasts and sandwiches', 'Soups', 'Smoothies and drinks']],
  ],
};
/** The kitchens a set may find there already. */
const BEFORE = ['altrincham', 'riverside', 'station-road', 'market-square', 'quayside', 'northgate'];
/** Altrincham has no oven, so its breads go to the rice station. */
const ALTRINCHAM_INSTEAD: Record<string, string> = { Oven: 'Rice' };

const SOFT_DRINKS: Dish[] = [
  ['Cola 330ml', 'Chilled can.', 150, []],
  ['Sparkling Lemonade 330ml', 'Chilled can.', 150, []],
];

const MENUS: Menu[] = [
  {
    brand: 'bunmob',
    groups: [{ name: 'Choose a fry seasoning', min: 1, max: 1, options: [['Sea salt', 0], ['Smoked paprika', 0], ['Garlic and herb', 30]] }],
    categories: {
      Burgers: [
        ['Smoky BBQ Smash', 'Two patties, smoked cheese, crispy onions, BBQ sauce.', 945, ['cereals_gluten', 'milk', 'mustard', 'sesame'], ['Extras']],
        ['Hot Honey Smash', 'Two patties, chilli honey, pickled chillies, cheese.', 945, ['cereals_gluten', 'milk', 'sesame'], ['Extras']],
        ['Mushroom Melt', 'Garlic mushrooms, melted cheese, herb mayo.', 795, ['cereals_gluten', 'eggs', 'milk', 'mustard', 'sesame'], ['Extras']],
        ['Garden Smash (vegan)', 'Plant-based patty, lettuce, tomato, vegan burger sauce.', 845, ['cereals_gluten', 'mustard', 'sesame', 'soya']],
      ],
      Sides: [
        ['Seasoned Curly Fries', 'Twice-cooked, with your choice of seasoning.', 375, ['cereals_gluten'], ['Choose a fry seasoning']],
        ['Onion Rings', 'Six thick-cut rings in crisp batter.', 395, ['cereals_gluten', 'milk']],
        ['House Slaw', 'Cabbage, carrot, light mustard mayo.', 250, ['eggs', 'mustard']],
      ],
      Drinks: SOFT_DRINKS,
    },
  },
  {
    brand: 'chickwave',
    groups: [{ name: 'How hot?', min: 1, max: 1, options: [['Mild', 0], ['Medium', 0], ['Hot', 0], ['Very hot', 0]] }],
    categories: {
      Chicken: [
        ['12 Crispy Wings', 'A sharing box of buttermilk-fried wings.', 1150, ['cereals_gluten', 'eggs', 'milk'], ['How hot?', 'Choose a dip']],
        ['5 Chicken Tenders', 'Hand-breaded breast strips.', 745, ['cereals_gluten', 'eggs', 'milk'], ['Choose a dip']],
        ['Half Grilled Chicken', 'Marinated overnight, finished on the grill.', 1045, ['mustard'], ['How hot?']],
      ],
      'Burgers and wraps': [
        ['Crispy Chicken Burger', 'Fried thigh, pickles, slaw, soft bun.', 825, ['cereals_gluten', 'eggs', 'milk', 'mustard', 'sesame'], ['How hot?']],
        ['Grilled Chicken Wrap', 'Grilled thigh, salad, garlic yoghurt.', 745, ['cereals_gluten', 'milk', 'mustard'], ['How hot?']],
        ['Halloumi Wrap', 'Grilled halloumi, roasted pepper, sweet chilli.', 725, ['cereals_gluten', 'milk']],
      ],
      Sides: [
        ['Spiced Fries', 'Tossed in our house spice mix.', 325, []],
        ['Corn on the Cob', 'Two pieces with herb butter.', 295, ['milk']],
        ['Mac and Cheese', 'Three cheeses, toasted crumbs.', 445, ['cereals_gluten', 'milk', 'mustard']],
      ],
      Drinks: SOFT_DRINKS,
    },
  },
  {
    brand: 'biryanism',
    groups: [{ name: 'Choose your rice', min: 1, max: 1, options: [['Plain basmati', 0], ['Pilau rice', 50], ['No rice', 0]] }],
    categories: {
      Biryani: [
        ['Lamb Biryani', 'Slow-cooked lamb shoulder, saffron, browned onions.', 1295, ['milk', 'tree_nuts'], ['Choose a size']],
        ['King Prawn Biryani', 'Prawns, coastal spices, curry leaf.', 1345, ['crustaceans', 'milk'], ['Choose a size']],
        ['Paneer Biryani', 'Spiced paneer, peppers, mint.', 995, ['milk'], ['Choose a size']],
      ],
      Curries: [
        ['Butter Chicken', 'Tomato and butter sauce, gently spiced.', 1045, ['milk', 'tree_nuts'], ['Choose your rice']],
        ['Lamb Karahi', 'Lamb, tomato, ginger and green chilli.', 1145, [], ['Choose your rice']],
        ['Chickpea Masala (vegan)', 'Chickpeas in a dark onion sauce.', 845, [], ['Choose your rice']],
      ],
      Breads: [
        ['Butter Naan', 'Soft bread brushed with butter.', 275, ['cereals_gluten', 'milk']],
        ['Garlic Naan', 'With garlic and coriander.', 325, ['cereals_gluten', 'milk']],
      ],
      Sides: [['Onion Bhajis', 'Four crisp bhajis with mint chutney.', 425, ['mustard']]],
      Drinks: [['Mango Lassi', 'Yoghurt and mango, served cold.', 325, ['milk']], ...SOFT_DRINKS],
    },
  },
  {
    brand: 'bch',
    groups: [],
    categories: {
      Combos: [
        ['Biryani + Wings', 'Half biryani, four crispy wings.', 1245, ['cereals_gluten', 'eggs', 'milk'], ['Choose a size']],
        ['Vegetable Biryani + Bhajis', 'Half vegetable biryani, two onion bhajis.', 1045, ['milk', 'mustard'], ['Choose a size']],
        ['Rice Box + Tenders', 'Spiced rice, three tenders, garlic mayo.', 995, ['cereals_gluten', 'eggs', 'milk', 'mustard']],
      ],
      'Family boxes': [
        ['Family Box for Four', 'Two large biryanis, twelve wings, raita and four drinks.', 4295, ['cereals_gluten', 'eggs', 'milk', 'tree_nuts']],
        ['Box for Two', 'One large biryani, six wings, raita and two drinks.', 2295, ['cereals_gluten', 'eggs', 'milk', 'tree_nuts']],
      ],
      Drinks: SOFT_DRINKS,
    },
  },
  {
    brand: 'dough-parade',
    groups: [
      { name: 'Choose a size', min: 1, max: 1, options: [['10 inch', 0], ['12 inch', 300], ['14 inch', 550]] },
      { name: 'Extra toppings', min: 0, max: 4, options: [['Extra mozzarella', 130], ['Mushrooms', 90], ['Olives', 90], ['Pepperoni', 150], ['Fresh chilli', 60]] },
    ],
    categories: {
      Pizzas: [
        ['Classic Margherita', 'Tomato, mozzarella, basil.', 895, ['cereals_gluten', 'milk'], ['Choose a size', 'Extra toppings']],
        ['Double Pepperoni', 'Two kinds of pepperoni, mozzarella, oregano.', 1095, ['cereals_gluten', 'milk'], ['Choose a size', 'Extra toppings']],
        ['Garden Feast', 'Peppers, red onion, mushrooms, sweetcorn, olives.', 1045, ['cereals_gluten', 'milk'], ['Choose a size', 'Extra toppings']],
        ['BBQ Chicken', 'Grilled chicken, red onion, BBQ base.', 1145, ['cereals_gluten', 'milk', 'mustard'], ['Choose a size', 'Extra toppings']],
        ['Four Cheese', 'Mozzarella, cheddar, blue cheese and goat’s cheese.', 1125, ['cereals_gluten', 'milk'], ['Choose a size', 'Extra toppings']],
        ['Fiery Beef', 'Spiced beef, jalapeños, chilli oil.', 1195, ['cereals_gluten', 'milk'], ['Choose a size', 'Extra toppings']],
      ],
      Sides: [
        ['Garlic Bread', 'Stone-baked, with garlic butter.', 425, ['cereals_gluten', 'milk']],
        ['Dough Balls', 'Eight, with garlic butter to dip.', 475, ['cereals_gluten', 'milk']],
      ],
      'Dips and drinks': [['Garlic and Herb Dip', 'A small pot.', 80, ['eggs', 'mustard']], ...SOFT_DRINKS],
    },
  },
  {
    brand: 'noodle-harbour',
    groups: [
      { name: 'Choose a protein', min: 1, max: 1, options: [['Chicken', 0], ['Beef', 150], ['Vegetables', 0]] },
      { name: 'Make it a feast', min: 0, max: 2, options: [['Extra noodles', 150], ['Extra vegetables', 120], ['Chilli crunch', 70]] },
    ],
    categories: {
      Noodles: [
        ['Harbour Chow Mein', 'Egg noodles, beansprouts, spring onion, soy.', 925, ['cereals_gluten', 'eggs', 'sesame', 'soya'], ['Choose a protein', 'Make it a feast']],
        ['Sticky Chilli Noodles', 'Thick noodles in a sweet chilli glaze.', 975, ['cereals_gluten', 'sesame', 'soya'], ['Choose a protein', 'Make it a feast']],
        ['Prawn Rice Noodles', 'Flat rice noodles, prawns, lime, crushed peanuts.', 1095, ['crustaceans', 'eggs', 'fish', 'peanuts', 'soya'], ['Make it a feast']],
      ],
      'Rice bowls': [
        ['Katsu Chicken Bowl', 'Crisp chicken, curry sauce, sticky rice.', 1045, ['cereals_gluten', 'eggs', 'mustard', 'soya']],
        ['Teriyaki Salmon Bowl', 'Glazed salmon, greens, sesame rice.', 1245, ['cereals_gluten', 'fish', 'sesame', 'soya']],
        ['Black Bean Tofu Bowl (vegan)', 'Crisp tofu, peppers, black bean sauce.', 925, ['cereals_gluten', 'sesame', 'soya']],
      ],
      'Small plates': [
        ['Chicken Dumplings', 'Six, steamed or pan-fried, with soy dip.', 595, ['cereals_gluten', 'sesame', 'soya']],
        ['Vegetable Spring Rolls', 'Four, with sweet chilli dip.', 495, ['cereals_gluten', 'sesame', 'soya']],
        ['Prawn Crackers', 'A bag to share.', 275, ['crustaceans']],
      ],
      Drinks: SOFT_DRINKS,
    },
  },
  {
    brand: 'sugar-lane',
    groups: [
      { name: 'Choose a sauce', min: 1, max: 1, options: [['Chocolate', 0], ['Salted caramel', 0], ['Strawberry', 0]] },
      { name: 'On top', min: 0, max: 2, options: [['Whipped cream', 80], ['Marshmallows', 80], ['Vanilla ice cream', 150]] },
    ],
    categories: {
      'Warm desserts': [
        ['Warm Cookie Dough', 'Soft-baked, with chocolate chips.', 595, ['cereals_gluten', 'eggs', 'milk', 'soya'], ['Choose a sauce', 'On top']],
        ['Fudge Brownie', 'Dense chocolate brownie, served warm.', 495, ['cereals_gluten', 'eggs', 'milk', 'soya'], ['On top']],
        ['Sticky Date Pudding', 'With toffee sauce.', 545, ['cereals_gluten', 'eggs', 'milk'], ['On top']],
      ],
      Waffles: [
        ['Classic Waffle', 'Crisp outside, soft inside.', 575, ['cereals_gluten', 'eggs', 'milk', 'soya'], ['Choose a sauce', 'On top']],
        ['Berry Waffle', 'Mixed berries and whipped cream.', 675, ['cereals_gluten', 'eggs', 'milk']],
        ['Banana Waffle', 'Banana, salted caramel, toasted pecans.', 695, ['cereals_gluten', 'eggs', 'milk', 'tree_nuts']],
      ],
      Shakes: [
        ['Vanilla Shake', 'Thick, made with ice cream.', 445, ['milk'], ['On top']],
        ['Chocolate Fudge Shake', 'Blended with brownie pieces.', 495, ['cereals_gluten', 'eggs', 'milk', 'soya'], ['On top']],
        ['Strawberry Shake', 'With real strawberries.', 475, ['milk'], ['On top']],
      ],
    },
  },
];

const FIRST: Extras = { label: 'Extra kitchens', brands: BRANDS, kitchens: KITCHENS, menus: MENUS, alsoAt: {} };

export async function seedExtras(prisma: PrismaClient, tenantId: string, companyId: string): Promise<void> {
  for (const set of [FIRST, MORE, MORE_DISHES]) await seedSet(prisma, tenantId, companyId, set);
}

async function seedSet(prisma: PrismaClient, tenantId: string, companyId: string, { label, brands: newBrands, kitchens, menus, alsoAt }: Extras): Promise<void> {
  const [firstDish] = Object.values(menus[0].categories)[0][0];
  const there = kitchens.length > 0
    ? await prisma.location.findFirst({ where: { tenantId, slug: kitchens[0].slug } })
    : await prisma.product.findFirst({ where: { tenantId, name: firstDish, brand: { slug: menus[0].brand } } });
  if (there) {
    console.log(`${label}: already there, left as they were.`);
    return;
  }
  await prisma.$transaction(
    async (tx) => {
      await tx.brand.createMany({ data: newBrands.map((b) => ({ ...b, tenantId, companyId, picture: BRAND_PICTURES[b.slug], photo: BRAND_PHOTOS[b.slug] })), skipDuplicates: true });
      const brandId = new Map((await tx.brand.findMany({ where: { tenantId } })).map((b) => [b.slug, b.id]));

      for (const menu of menus) {
        const scope = { tenantId, brandId: brandId.get(menu.brand)! };
        const groups = new Map((await tx.modifierGroup.findMany({ where: scope })).map((g) => [g.name, g.id]));
        for (const { name, min, max, options } of menu.groups) {
          if (groups.has(name)) continue;
          const { id: groupId } = await tx.modifierGroup.create({ data: { ...scope, name, minSelect: min, maxSelect: max, sortOrder: groups.size } });
          await tx.modifier.createMany({ data: options.map(([option, priceDeltaPence], i) => ({ tenantId, groupId, name: option, priceDeltaPence, sortOrder: i })) });
          groups.set(name, groupId);
        }
        const lastCategory = await tx.category.aggregate({ where: scope, _max: { sortOrder: true } });
        const firstNew = Math.max(10, (lastCategory._max.sortOrder ?? -1) + 1);
        for (const [name, dishes] of Object.entries(menu.categories)) {
          const existing = await tx.category.findFirst({ where: { ...scope, name }, include: { products: { select: { name: true, sortOrder: true } } } });
          const category = existing ?? (await tx.category.create({ data: { ...scope, name, sortOrder: firstNew + Object.keys(menu.categories).indexOf(name) } }));
          const there = new Set(existing?.products.map((p) => p.name));
          const last = Math.max(-1, ...(existing?.products.map((p) => p.sortOrder) ?? []));
          for (const [i, [dish, description, pricePence, allergens, groupNames = []]] of dishes.entries()) {
            if (there.has(dish)) continue;
            const { id: productId } = await tx.product.create({
              data: { ...scope, categoryId: category.id, name: dish, description, pricePence, allergens, taxRateId: TAX_RATES.standard.id, sortOrder: last + 1 + i, picture: pictureOf(dish), photo: photoOf(dish) },
            });
            // A group an admin has renamed or removed is skipped.
            const groupIds = groupNames.flatMap((g) => groups.get(g) ?? []);
            await tx.productModifierGroup.createMany({ data: groupIds.map((groupId, sortOrder) => ({ tenantId, productId, groupId, sortOrder })) });
          }
        }
      }

      const locations = (await tx.location.findMany({ where: { tenantId, slug: { in: BEFORE } } })).map(({ id, slug }) => ({ id, slug }));
      await tx.brandLocation.createMany({
        data: locations.flatMap((l) => (alsoAt[l.slug] ?? []).map((b) => ({ tenantId, locationId: l.id, brandId: brandId.get(b)! }))),
        skipDuplicates: true,
      });
      for (const { slug, name, address, brands, leadMinutes, hours, areas } of kitchens) {
        const [addressLine1, city, postcode] = address;
        const phone = `0161 496 0${100 + locations.length}`; // Ofcom keeps these numbers for made-up use
        const { id: locationId } = await tx.location.create({
          data: { tenantId, companyId, slug, name, addressLine1, city, postcode, phone, collectionLeadMinutes: leadMinutes, busyOrders: 3, busyMinutes: 5 },
        });
        locations.push({ id: locationId, slug });
        await tx.brandLocation.createMany({ data: brands.map((b) => ({ tenantId, locationId, brandId: brandId.get(b)! })) });
        await tx.openingHours.createMany({
          data: Object.entries(hours).map(([weekday, [opens, closes]]) => ({ tenantId, locationId, weekday: Number(weekday), opensMinute: opens * 60, closesMinute: closes * 60 })),
        });
        for (const { codes, ...area } of areas) {
          const { id: areaId } = await tx.deliveryArea.create({ data: { tenantId, locationId, ...area } });
          await tx.deliveryPostcode.createMany({ data: codes.map((code) => ({ tenantId, locationId, areaId, code })) });
        }
      }

      const categories = await tx.category.findMany({ where: { tenantId }, include: { stations: { select: { locationId: true } }, brand: { select: { slug: true, locations: { select: { locationId: true } } } } } });
      for (const { id: locationId, slug } of locations) {
        for (const [stationName, cooks] of Object.entries(STATIONS)) {
          const mine = categories.filter(
            (c) =>
              c.brand.locations.some((l) => l.locationId === locationId) &&
              !c.stations.some((s) => s.locationId === locationId) && // one that already has a station here keeps it
              cooks.some(([brand, names]) => brand === c.brand.slug && names.includes(c.name)),
          );
          if (mine.length === 0) continue;
          const name = slug === 'altrincham' ? (ALTRINCHAM_INSTEAD[stationName] ?? stationName) : stationName;
          const station =
            (await tx.station.findFirst({ where: { tenantId, locationId, name } })) ?? (await tx.station.create({ data: { tenantId, locationId, name } }));
          await tx.categoryStation.createMany({ data: mine.map((c) => ({ tenantId, locationId, stationId: station.id, categoryId: c.id })), skipDuplicates: true });
        }
      }
    },
    { timeout: 60_000 },
  );
  console.log(`${label}: ${kitchens.length} kitchens, ${newBrands.length} brands and more dishes created.`);
}
