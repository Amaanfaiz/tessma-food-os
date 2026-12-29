/** Which drawing and photo go with each made-up dish and brand (ADR 0027 and 0030). */
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { FoodPhoto, FoodPicture } from '../src/generated/prisma/enums.js';

export const BRAND_PICTURES: Record<string, FoodPicture> = {
  bunmob: 'burger',
  chickwave: 'fried_chicken',
  biryanism: 'biryani',
  bch: 'chicken_wings',
  'dough-parade': 'pizza',
  'noodle-harbour': 'noodles',
  'sugar-lane': 'waffle',
};

/** The first match wins, so the more exact words come first. */
const DISHES: [RegExp, FoodPicture][] = [
  [/rice box|bowl/i, 'rice_bowl'],
  [/biryani/i, 'biryani'],
  [/thigh box/i, 'rice_bowl'],
  [/wrap|tacos|burrito|quesadilla/i, 'wrap'],
  [/burger|smash|mushroom melt/i, 'burger'],
  [/fries/i, 'fries'],
  [/onion rings|bhajis/i, 'onion_rings'],
  [/wings/i, 'chicken_wings'],
  [/tenders|grilled chicken|family box|box for two/i, 'fried_chicken'],
  [/butter chicken|karahi|masala/i, 'curry'],
  [/naan/i, 'naan'],
  [/margherita|pepperoni|garden feast|bbq chicken|four cheese|fiery beef/i, 'pizza'],
  [/garlic bread|dough balls/i, 'garlic_bread'],
  [/noodles|chow mein/i, 'noodles'],
  [/dumplings/i, 'dumplings'],
  [/spring rolls/i, 'spring_rolls'],
  [/slaw|raita|dip|mac and cheese|corn on the cob/i, 'side_pot'],
  [/waffle/i, 'waffle'],
  [/brownie|cookie dough|date pudding/i, 'brownie'],
  [/shake|lassi|smoothie/i, 'milkshake'],
  [/cola|lemonade|water/i, 'cold_drink'],
];
export const pictureOf = (dish: string): FoodPicture | null => DISHES.find(([words]) => words.test(dish))?.[1] ?? null;

/** Only while nothing has a drawing yet, so the seed never overwrites a choice made in the admin screens. */
export async function seedPictures(prisma: PrismaClient, tenantId: string): Promise<void> {
  const chosen = { where: { tenantId, picture: { not: null } } };
  if ((await prisma.product.count(chosen)) + (await prisma.brand.count(chosen)) > 0) return;
  const products = await prisma.product.findMany({ where: { tenantId }, select: { id: true, name: true } });
  const without = products.filter((p) => !pictureOf(p.name));
  await prisma.$transaction([
    ...Object.entries(BRAND_PICTURES).map(([slug, picture]) => prisma.brand.updateMany({ where: { tenantId, slug }, data: { picture } })),
    ...[...new Set(DISHES.map(([, picture]) => picture))].map((picture) =>
      prisma.product.updateMany({
        where: { tenantId, id: { in: products.filter((p) => pictureOf(p.name) === picture).map((p) => p.id) } },
        data: { picture },
      }),
    ),
  ]);
  console.log(`Pictures: ${products.length - without.length} dishes have a drawing; without one: ${without.map((p) => p.name).join(', ') || 'none'}.`);
}

export const BRAND_PHOTOS: Record<string, FoodPhoto> = {
  bunmob: 'smash_burger',
  chickwave: 'fried_chicken',
  biryanism: 'biryani_feast',
  bch: 'chicken_and_rice',
  'dough-parade': 'pepperoni_pizza',
  'noodle-harbour': 'noodles',
  'sugar-lane': 'waffle',
  'casa-cactus': 'beef_tacos',
  'ember-and-skewer': 'chicken_skewers',
  'leaf-and-grain': 'harvest_bowl',
};
/** Only dishes the photo really looks like. The others keep their drawing. */
const DISH_PHOTOS: Record<string, FoodPhoto> = {
  'Lamb Biryani': 'lamb_biryani',
  'Chicken Dum Biryani': 'chicken_biryani',
  'King Prawn Biryani': 'prawn_biryani',
  'Paneer Biryani': 'paneer_biryani',
  'Double Smash Burger': 'double_burger',
  'Classic Smash Burger': 'smash_burger',
  'Loaded Fries': 'loaded_fries',
  'Skin-on Fries': 'fries',
  'Classic Fries': 'fries',
  'Onion Rings': 'onion_rings',
  'Chocolate Shake': 'chocolate_shake',
  'Crispy Chicken Burger': 'chicken_burger',
  'Grilled Chicken Wrap': 'chicken_wrap',
  'Sticky BBQ Wings': 'chicken_wings',
  '6 Crispy Wings': 'crispy_wings',
  'Mac and Cheese': 'mac_and_cheese',
  'Butter Chicken': 'butter_chicken',
  'Lamb Karahi': 'lamb_curry',
  'Chickpea Masala (vegan)': 'chickpea_curry',
  'Garlic Naan': 'naan',
  'Mango Lassi': 'mango_lassi',
  'Chicken Tikka Skewers': 'chicken_skewers',
  'Classic Margherita': 'margherita_pizza',
  'Double Pepperoni': 'pepperoni_pizza',
  'Garden Feast': 'vegetable_pizza',
  'BBQ Chicken': 'bbq_pizza',
  'Garlic Bread': 'garlic_bread',
  'Harbour Chow Mein': 'noodles',
  'House Ramen': 'ramen',
  'Katsu Chicken Bowl': 'katsu_curry',
  'Teriyaki Salmon Bowl': 'salmon_rice',
  'Chicken Fried Rice': 'fried_rice',
  'Chicken Dumplings': 'dumplings',
  'Vegetable Spring Rolls': 'spring_rolls',
  'Berry Waffle': 'waffle',
  'Fudge Brownie': 'brownie',
  'Chocolate Brownie': 'brownie',
  'Chocolate Fudge Shake': 'chocolate_shake',
  'Strawberry Shake': 'strawberry_shake',
  'Berry Cheesecake': 'cheesecake',
  'Chocolate Chip Cookies': 'cookies',
  'Cinnamon Churros': 'churros',
  'Chargrilled Beef Tacos': 'beef_tacos',
  'Crispy Fish Tacos': 'fish_tacos',
  'Lime Prawn Tacos': 'prawn_tacos',
  'Beef and Bean Burrito': 'beef_burrito',
  'Chicken Burrito': 'chicken_burrito',
  'Burrito Bowl': 'burrito_bowl',
  'Cheese Quesadilla': 'quesadilla',
  'Loaded Nachos': 'nachos',
  'Chips and Guacamole': 'guacamole',
  'Chicken Skewers': 'chicken_skewers',
  'Mixed Grill Plate': 'mixed_grill',
  'Chicken Shawarma Wrap': 'shawarma_wrap',
  Falafel: 'falafel',
  'Hummus and Flatbread': 'hummus',
  'Pistachio Baklava': 'baklava',
  'Chicken Caesar Salad': 'caesar_salad',
  'Greek Salad': 'greek_salad',
  'Salmon Poke Bowl': 'salmon_poke',
  'Harvest Bowl': 'harvest_bowl',
  'Roast Tomato Soup': 'tomato_soup',
  'Mango Smoothie': 'mango_smoothie',
  'Cola 330ml': 'cola',
  'Sparkling Lemonade 330ml': 'lemonade',
  'Biryani + Crispy Chicken': 'biryani_crispy_chicken',
  'Biryani + Wings': 'biryani_wings',
  'Box for Two': 'biryani_box',
  'Family Box for Four': 'biryani_sharing',
  'Rice Box + Tenders': 'rice_box',
  'Spiced Fries': 'spiced_fries',
  'Still Water 500ml': 'still_water',
  'Vegetable Biryani + Bhajis': 'vegetable_rice',
  'Butter Naan': 'butter_naan',
  'Cucumber Raita': 'raita',
  'Onion Bhajis': 'onion_bhajis',
  'Paneer Butter Masala': 'paneer_curry',
  'Vegetable Biryani': 'vegetable_biryani',
  'Chilli Cheese Fries': 'chilli_fries',
  'Garden Smash (vegan)': 'vegan_burger',
  'Hot Honey Smash': 'hot_honey_burger',
  'House Slaw': 'coleslaw',
  'Mushroom Melt': 'mushroom_burger',
  'Seasoned Curly Fries': 'curly_fries',
  'Smoky BBQ Smash': 'bbq_burger',
  'Black Bean Tacos (vegan)': 'bean_tacos',
  '12 Crispy Wings': 'crispy_wings',
  '5 Chicken Tenders': 'chicken_tenders',
  'Corn on the Cob': 'corn_on_the_cob',
  'Grilled Thigh Box': 'chicken_thigh_rice',
  'Half Grilled Chicken': 'half_chicken',
  'Halloumi Wrap': 'halloumi_wrap',
  'Dough Balls': 'dough_balls',
  'Fiery Beef': 'beef_pizza',
  'Four Cheese': 'four_cheese_pizza',
  'Garlic and Herb Dip': 'herb_dip',
  'Falafel Wrap': 'falafel_wrap',
  'Lamb Kofta Wrap': 'kofta_wrap',
  'Black Bean Tofu Bowl (vegan)': 'tofu_bowl',
  'Prawn Crackers': 'prawn_crackers',
  'Prawn Rice Noodles': 'prawn_noodles',
  'Sticky Chilli Noodles': 'chilli_noodles',
  'Banana Waffle': 'banana_waffle',
  'Classic Waffle': 'classic_waffle',
  'Sticky Date Pudding': 'date_pudding',
  'Vanilla Shake': 'vanilla_shake',
  'Warm Cookie Dough': 'cookie_dough',
};
export const photoOf = (dish: string): FoodPhoto | null => DISH_PHOTOS[dish] ?? null;

/** Like the drawings: only while nothing has a photo yet. */
export async function seedPhotos(prisma: PrismaClient, tenantId: string): Promise<void> {
  const chosen = { where: { tenantId, photo: { not: null } } };
  if ((await prisma.product.count(chosen)) + (await prisma.brand.count(chosen)) > 0) return;
  await prisma.$transaction([
    ...Object.entries(BRAND_PHOTOS).map(([slug, photo]) => prisma.brand.updateMany({ where: { tenantId, slug }, data: { photo } })),
    ...Object.entries(DISH_PHOTOS).map(([name, photo]) => prisma.product.updateMany({ where: { tenantId, name }, data: { photo } })),
  ]);
}
