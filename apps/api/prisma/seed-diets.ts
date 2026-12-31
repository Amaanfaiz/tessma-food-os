/**
 * SYNTHETIC: which made-up dishes suit a diet, and how spicy they are (ADR 0042). Invented for the demo, like the dishes.
 * What isn't listed stays unconfirmed on purpose (a pesto with hard cheese, marshmallows), so the filters can be seen leaving it out.
 */
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { Diet, Spice } from '../src/generated/prisma/enums.js';

const VEGAN = [
  'Garden Smash (vegan)', 'Skin-on Fries', 'Classic Fries', 'Spiced Fries', 'Seasoned Curly Fries', 'Sweet Potato Fries', 'Potato Wedges',
  'Chickpea Masala (vegan)', 'Yellow Dal (vegan)', 'Plain Roti', 'Vegetable Samosas', 'Onion Bhajis', 'Yellow Rice', 'Garden Salad',
  'Black Bean Tacos (vegan)', 'Chips and Guacamole', 'Chips and Three Salsas', 'Spiced Rice',
  'Falafel', 'Hummus and Flatbread', 'Smoky Aubergine Dip', 'Tabbouleh', 'Stuffed Vine Leaves', 'Warm Flatbread',
  'Avocado Toast', 'Quinoa and Herb Salad', 'Red Lentil Soup (vegan)', 'Roast Tomato Soup', 'Fresh Fruit Salad', 'Berry Acai Bowl',
  'Black Bean Tofu Bowl (vegan)', 'Sticky Chilli Noodles', 'Vegetable Spring Rolls', 'Salted Edamame',
  'Cola 330ml', 'Sparkling Lemonade 330ml', 'Still Water 500ml', 'Peach Iced Tea', 'Lime Cooler', 'Fresh Mint Tea',
  'Mango Smoothie', 'Berry Smoothie', 'Green Smoothie', 'Fresh Orange Juice',
];
const VEGETARIAN = [
  'Mushroom Melt', 'Loaded Fries', 'Onion Rings', 'House Slaw', 'Mozzarella Sticks', 'Halloumi Wrap', 'Corn on the Cob', 'Mac and Cheese',
  'Vegetable Biryani', 'Vegetable Biryani + Bhajis', 'Paneer Biryani', 'Egg Biryani', 'Paneer Butter Masala', 'Saag Paneer', 'Curry and Rice Box',
  'Butter Naan', 'Garlic Naan', 'Flaky Paratha', 'Cucumber Raita', 'Gulab Jamun', 'Mango Lassi', 'Masala Chai',
  'Classic Margherita', 'Garden Feast', 'Mushroom and Thyme', 'Garlic Bread', 'Dough Balls', 'Caprese Salad', 'Garlic and Herb Dip',
  'Burrito Bowl', 'Cheese Quesadilla', 'Street Corn', 'Cinnamon Churros', 'Falafel Wrap', 'Grilled Halloumi', 'Baked Eggs in Tomato', 'Pistachio Baklava',
  'Harvest Bowl', 'Greek Salad', 'Roast Pumpkin Soup', 'Egg Fried Rice', 'Harbour Chow Mein', 'Milk Bubble Tea',
  'Vanilla Shake', 'Chocolate Shake', 'Strawberry Shake', 'Chocolate Fudge Shake', 'Iced Coffee', 'Chocolate Brownie', 'Fudge Brownie',
  'Chocolate Chip Cookies', 'Chocolate Fudge Cake', 'Red Velvet Cake', 'Carrot Cake', 'Apple Pie', 'Sugared Doughnuts', 'Box of Macarons',
  'Classic Waffle', 'Berry Waffle', 'Banana Waffle', 'Strawberry Pancake Stack', 'Fruit and Cream Crepe', 'Strawberry Sundae', 'Warm Cookie Dough', 'Sticky Date Pudding',
];
/** Every dish of these brands. The others also cook pork, or haven't said. */
const HALAL_BRANDS = ['biryanism', 'bch', 'ember-and-skewer'];

const MILD_TO_HOT: Spice[] = ['mild', 'medium', 'hot'];
const SPICE: [Spice[], string[]][] = [
  [['hot'], ['Buffalo Wings', 'Fiery Beef', 'Thai Green Curry']],
  [['medium'], ['Hot Honey Smash', 'Smoky BBQ Smash', 'Lamb Karahi', 'Sticky Chilli Noodles', 'Singapore Noodles', 'Loaded Nachos', 'Chilli con Carne', 'Chicken Enchiladas', 'Chilli Cheese Fries']],
  [['mild'], ['Spiced Fries', 'Butter Chicken', 'Chicken Tikka Masala', 'Paneer Butter Masala', 'Vegetable Samosas', 'Onion Bhajis', 'Katsu Chicken Bowl', 'Spiced Rice', 'Red Lentil Soup (vegan)']],
];
const NOT_SPICY = /drinks|desserts|cakes|shakes|waffles|pancakes|breads/i;
/** The dish asks how hot it should be. */
const ASKS = /how (spicy|hot)/i;

const DIETS: Record<string, Diet[]> = Object.fromEntries([
  ...VEGETARIAN.map((name): [string, Diet[]] => [name, ['vegetarian']]),
  ...VEGAN.map((name): [string, Diet[]] => [name, ['vegetarian', 'vegan']]),
]);

/** Only while nothing is confirmed yet, so an admin's own answers are never overwritten. */
export async function seedDiets(prisma: PrismaClient, tenantId: string): Promise<void> {
  if ((await prisma.product.count({ where: { tenantId, OR: [{ diets: { isEmpty: false } }, { spice: { isEmpty: false } }] } })) > 0) return;
  const products = await prisma.product.findMany({
    where: { tenantId },
    select: { id: true, name: true, brand: { select: { slug: true } }, category: { select: { name: true } }, modifierGroups: { select: { group: { select: { name: true } } } } },
  });
  await prisma.$transaction(
    products.map(({ id, name, brand, category, modifierGroups }) => {
      const spice = modifierGroups.some((m) => ASKS.test(m.group.name))
        ? MILD_TO_HOT
        : (SPICE.find(([, names]) => names.includes(name))?.[0] ?? (NOT_SPICY.test(category.name) ? (['not_spicy'] as Spice[]) : []));
      const diets: Diet[] = [...(DIETS[name] ?? []), ...(HALAL_BRANDS.includes(brand.slug) ? (['halal'] as Diet[]) : [])];
      return prisma.product.update({ where: { tenantId_id: { tenantId, id } }, data: { diets, spice } });
    }),
  );
  console.log(`Diets and spice: set for ${products.length} made-up dishes.`);
}
