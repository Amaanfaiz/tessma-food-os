/**
 * SYNTHETIC: what each dish asks before it goes in the basket. Prices and allergens are invented.
 * The kitchen reads the answers without the questions, so every answer has to make sense by itself:
 * "Large biryani, Hot wings", not "Large, Hot".
 */
import type { Allergen } from '../src/generated/prisma/enums.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';

type Option = [name: string, priceDeltaPence?: number, allergens?: Allergen[]];
type Question = { min: number; max: number; options: Option[] };
type BrandChoices = { questions: Record<string, Question>; /** Questions in order, then the dishes that ask them. */ dishes: [questions: string[], dishes: string[]][] };

const one = (...options: Option[]): Question => ({ min: 1, max: 1, options });
const upTo = (max: number, ...options: Option[]): Question => ({ min: 0, max, options });

const EGG_MUSTARD: Allergen[] = ['eggs', 'mustard'];
const KETCHUP: Option = ['Ketchup'];
const MAYO: Option = ['Mayonnaise', 0, EGG_MUSTARD];
const BBQ: Option = ['BBQ sauce', 40, ['mustard']];
const SWEET_CHILLI: Option = ['Sweet chilli sauce', 40];
const GARLIC_MAYO: Option = ['Garlic mayo dip', 50, EGG_MUSTARD];

const sauces = upTo(4, KETCHUP, MAYO, BBQ, SWEET_CHILLI, GARLIC_MAYO);
const goLarge = upTo(1, ['Large portion', 120]);
const spice = one(['Mild spice'], ['Medium spice'], ['Hot spice']);
const curryExtras = upTo(3, ['Mint yoghurt', 60, ['milk']], ['Mango chutney', 60], ['Tamarind chutney', 60], ['Lime pickle', 60, ['mustard']]);
const biryaniSpice = one(['Mild biryani'], ['Medium biryani'], ['Hot biryani']);
const mealDeal = (alone: string): Question =>
  one([alone], ['Meal: fries and cola', 350], ['Meal: fries and lemonade', 350], ['Meal: fries and still water', 320]);
const dipFor = (what: string): Question =>
  one([`Garlic mayo for the ${what}`, 0, EGG_MUSTARD], [`Smoky BBQ for the ${what}`, 0, ['mustard']], [`Mint yoghurt for the ${what}`, 0, ['milk']], [`Sweet chilli for the ${what}`], [`No dip for the ${what}`]);

export const CHOICES: Record<string, BrandChoices> = {
  bch: {
    questions: {
      'Which biryani?': one(['Chicken biryani', 0, ['milk']], ['Lamb biryani', 150, ['milk', 'tree_nuts']], ['Vegetable biryani', 0, ['milk']]),
      'How big is the biryani?': one(['Regular biryani'], ['Large biryani', 200]),
      'How spicy is the biryani?': biryaniSpice,
      'How hot are the wings?': one(['Plain crispy wings'], ['Hot wings'], ['Extra hot wings'], ['Sticky BBQ wings', 50, ['mustard']]),
      'How hot is the chicken?': one(['Plain crispy chicken'], ['Hot chicken'], ['Extra hot chicken']),
      'Which dip with the wings?': dipFor('wings'),
      'Which dip with the chicken?': dipFor('chicken'),
      'Which dip with the tenders?': dipFor('tenders'),
      'How spicy is the curry?': one(['Mild curry'], ['Medium curry'], ['Hot curry']),
      'Which drinks in the box?': one(['All cola'], ['All lemonade'], ['Cola and lemonade'], ['All still water']),
      'Extra chutneys and dips': curryExtras,
      'Sauces on the side': sauces,
      'Bigger portion?': goLarge,
    },
    dishes: [
      [['Which biryani?', 'How big is the biryani?', 'How spicy is the biryani?', 'How hot are the wings?', 'Which dip with the wings?'], ['Biryani + Wings']],
      [['Which biryani?', 'How big is the biryani?', 'How spicy is the biryani?', 'How hot is the chicken?', 'Which dip with the chicken?'], ['Biryani + Crispy Chicken']],
      [['How big is the biryani?', 'How spicy is the biryani?', 'Extra chutneys and dips'], ['Vegetable Biryani + Bhajis']],
      [['Which biryani?', 'How spicy is the biryani?', 'How hot are the wings?', 'Which dip with the wings?', 'Which drinks in the box?'], ['Box for Two', 'Family Box for Four']],
      [['How hot is the chicken?', 'Extra chutneys and dips'], ['Tandoori Chicken + Rice']],
      [['Which dip with the tenders?'], ['Rice Box + Tenders']],
      [['How spicy is the curry?', 'Extra chutneys and dips'], ['Curry and Rice Box']],
      [['How hot is the chicken?', 'Which dip with the chicken?'], ['Popcorn Chicken']],
      [['Which dip with the wings?'], ['Sticky BBQ Wings']],
      [['Extra chutneys and dips'], ['Onion Bhajis', 'Vegetable Samosas']],
      [['Bigger portion?', 'Sauces on the side'], ['Spiced Fries']],
      [['Bigger portion?'], ['Yellow Rice']],
    ],
  },
  biryanism: {
    questions: {
      'How spicy?': spice,
      'What comes with it?': one(['With raita', 0, ['milk']], ['With curry sauce', 0, ['mustard']], ['No raita or sauce']),
      'Add to your biryani': upTo(3, ['Boiled egg', 100, ['eggs']], ['Extra crispy onions', 60, ['cereals_gluten']], ['Extra curry sauce', 120, ['mustard']]),
      'Extra chutneys': curryExtras,
      'How sweet?': one(['With sugar'], ['A little sugar'], ['No sugar']),
    },
    dishes: [
      [['Choose a size', 'How spicy?', 'What comes with it?', 'Add to your biryani'], ['Chicken Dum Biryani', 'Egg Biryani', 'King Prawn Biryani', 'Lamb Biryani', 'Paneer Biryani', 'Vegetable Biryani']],
      [['Choose your rice', 'How spicy?', 'Extra chutneys'], ['Butter Chicken', 'Chicken Tikka Masala', 'Chickpea Masala (vegan)', 'Coconut Fish Curry', 'King Prawn Curry', 'Lamb Karahi', 'Paneer Butter Masala', 'Saag Paneer', 'Yellow Dal (vegan)']],
      [['Extra chutneys'], ['Chicken Tikka Skewers', 'Tandoori Chicken', 'Onion Bhajis', 'Vegetable Samosas']],
      [['How sweet?'], ['Masala Chai']],
    ],
  },
  bunmob: {
    questions: {
      'Make it a meal?': mealDeal('Burger only'),
      'Hot dog meal?': mealDeal('Hot dog only'),
      'Leave anything out?': upTo(5, ['No onions'], ['No pickles'], ['No tomato'], ['No lettuce'], ['No sauce']),
      'Sauces on the side': sauces,
      'Bigger portion?': goLarge,
      'Finish your shake': upTo(3, ['Whipped cream', 60, ['milk']], ['Chocolate sauce', 50, ['milk', 'soya']], ['Caramel sauce', 50, ['milk']]),
    },
    dishes: [
      [['Make it a meal?', 'Extras', 'Leave anything out?', 'Sauces on the side'], ['Bacon Stack', 'Classic Smash Burger', 'Double Smash Burger', 'Grilled Chicken Burger', 'Hot Honey Smash', 'Mushroom Melt', 'Smoky BBQ Smash']],
      [['Make it a meal?', 'Leave anything out?', 'Sauces on the side'], ['Crispy Fish Burger', 'Garden Smash (vegan)']],
      [['Hot dog meal?', 'Sauces on the side'], ['Classic Hot Dog']],
      [['Choose a fry seasoning', 'Bigger portion?', 'Sauces on the side'], ['Seasoned Curly Fries']],
      [['Bigger portion?', 'Sauces on the side'], ['Skin-on Fries', 'Sweet Potato Fries', 'Potato Wedges', 'Onion Rings']],
      [['Sauces on the side'], ['Mozzarella Sticks', 'Loaded Fries', 'Chilli Cheese Fries']],
      [['Finish your shake'], ['Vanilla Shake', 'Chocolate Shake', 'Strawberry Shake']],
    ],
  },
  chickwave: {
    questions: {
      'Which dip with it?': dipFor('chicken'),
      'Make it a meal?': mealDeal('No meal'),
      'Leave anything out?': upTo(4, ['No salad'], ['No pickles'], ['No slaw'], ['No sauce']),
      'Sauces on the side': sauces,
      'Bigger portion?': goLarge,
      'Salad dressing': one(['Dressing mixed in'], ['Dressing on the side'], ['No dressing']),
    },
    dishes: [
      [['How hot?', 'Which dip with it?', 'Sauces on the side'], ['6 Crispy Wings', '12 Crispy Wings', '5 Chicken Tenders', 'Popcorn Chicken', 'Chicken Nuggets', 'Buffalo Wings', 'Grilled Thigh Box']],
      [['How hot?', 'Which dip with it?'], ['Half Grilled Chicken', 'Whole Roast Chicken']],
      [['Which dip with it?'], ['Sticky BBQ Wings']],
      [['How hot?'], ['Chicken and Waffles']],
      [['How hot?', 'Make it a meal?', 'Leave anything out?', 'Sauces on the side'], ['Crispy Chicken Burger', 'Grilled Chicken Burger', 'Grilled Chicken Wrap']],
      [['Make it a meal?', 'Leave anything out?', 'Sauces on the side'], ['Halloumi Wrap']],
      [['Bigger portion?', 'Sauces on the side'], ['Classic Fries', 'Spiced Fries', 'Onion Rings']],
      [['Bigger portion?'], ['Mac and Cheese', 'Yellow Rice', 'House Slaw']],
      [['Salad dressing'], ['Garden Salad']],
    ],
  },
  'casa-cactus': {
    questions: {
      'Which beans?': one(['Black beans'], ['Refried beans'], ['No beans']),
      'How spicy?': spice,
      'Leave anything out?': upTo(4, ['No onion'], ['No coriander'], ['No lettuce'], ['No soured cream']),
      'Extra dips': upTo(3, ['Guacamole pot', 150], ['Soured cream pot', 80, ['milk']], ['Hot chilli salsa pot', 60]),
      'Dipping sauce': one(['Chocolate dip', 0, ['milk', 'soya']], ['Caramel dip', 0, ['milk']], ['No dip']),
    },
    dishes: [
      [['Choose a salsa', 'Add extras', 'Leave anything out?'], ['Chargrilled Beef Tacos', 'Crispy Fish Tacos', 'Lime Prawn Tacos', 'Pulled Pork Tacos', 'Chicken Fajitas']],
      [['Choose a salsa', 'Leave anything out?'], ['Black Bean Tacos (vegan)']],
      [['Which beans?', 'Choose a salsa', 'Add extras', 'Leave anything out?'], ['Chicken Burrito', 'Beef and Bean Burrito', 'Burrito Bowl']],
      [['Choose a salsa', 'Add extras'], ['Cheese Quesadilla']],
      [['How spicy?', 'Add extras'], ['Chicken Enchiladas', 'Chilli con Carne']],
      [['Extra dips'], ['Loaded Nachos', 'Chips and Guacamole', 'Chips and Three Salsas']],
      [['Dipping sauce'], ['Cinnamon Churros']],
    ],
  },
  'dough-parade': {
    questions: {
      'Which crust?': one(['Classic crust'], ['Thin and crispy crust'], ['Cheese-stuffed crust', 200, ['milk']]),
      'Dips for your crust': upTo(3, ['Garlic and herb dip pot', 80, EGG_MUSTARD], ['BBQ dip pot', 80, ['mustard']], ['Chilli honey pot', 80]),
      'Finish your pasta': upTo(3, ['Extra grated cheese', 80, ['milk']], ['Chilli flakes'], ['Slice of garlic bread', 150, ['cereals_gluten', 'milk']]),
      'Make it cheesy?': upTo(1, ['Melted cheese on top', 120, ['milk']]),
      'On the side': upTo(1, ['Vanilla ice cream scoop', 150, ['milk']], ['Pouring cream', 60, ['milk']]),
    },
    dishes: [
      [['Choose a size', 'Which crust?', 'Extra toppings', 'Dips for your crust'], ['BBQ Chicken', 'Classic Margherita', 'Double Pepperoni', 'Fiery Beef', 'Four Cheese', 'Garden Feast', 'Ham and Rocket', 'Mushroom and Thyme', 'Pineapple and Ham']],
      [['Extra toppings', 'Dips for your crust'], ['Folded Calzone']],
      [['Finish your pasta'], ['Bacon Carbonara', 'Beef Lasagne', 'Green Pesto Pasta', 'Spaghetti Bolognese']],
      [['Make it cheesy?', 'Dips for your crust'], ['Garlic Bread', 'Dough Balls']],
      [['On the side'], ['Chocolate Brownie', 'Berry Cheesecake']],
    ],
  },
  'noodle-harbour': {
    questions: {
      'How spicy?': one(['Not spicy'], ['Medium spice'], ['Hot spice']),
      'Steamed or fried?': one(['Steamed'], ['Pan-fried']),
      'Extra dips': upTo(3, ['Soy dip', 40, ['cereals_gluten', 'soya']], ['Sweet chilli dip', 40], ['Chilli oil', 60, ['sesame', 'soya']]),
      'Add to your soup': upTo(3, ['Soft-boiled egg', 120, ['eggs', 'soya']], ['Extra soup noodles', 150, ['cereals_gluten']], ['Chilli oil on top', 60, ['sesame', 'soya']]),
      'How sweet?': one(['Full sweetness'], ['Half sweetness'], ['Unsweetened']),
      'How much ice?': one(['Normal ice'], ['Less ice'], ['No ice']),
    },
    dishes: [
      [['Choose a protein', 'How spicy?', 'Make it a feast'], ['Harbour Chow Mein', 'Sticky Chilli Noodles']],
      [['How spicy?', 'Make it a feast'], ['Prawn Rice Noodles', 'Singapore Noodles', 'Chicken Fried Rice']],
      [['Choose a protein', 'How spicy?', 'Add to your soup'], ['House Ramen']],
      [['How spicy?', 'Add to your soup'], ['Beef Pho']],
      [['Choose a protein', 'How spicy?'], ['Thai Green Curry']],
      [['How spicy?', 'Extra dips'], ['Black Bean Tofu Bowl (vegan)', 'Katsu Chicken Bowl', 'Sweet and Sour Chicken', 'Teriyaki Salmon Bowl']],
      [['Steamed or fried?', 'Extra dips'], ['Chicken Dumplings']],
      [['Extra dips'], ['Vegetable Spring Rolls', 'Pork Bao Buns', 'Mixed Sushi Rolls', 'Prawn Crackers']],
      [['How sweet?', 'How much ice?'], ['Milk Bubble Tea']],
    ],
  },
  'sugar-lane': {
    questions: {
      'Serve it with': upTo(2, ['Scoop of vanilla ice cream', 150, ['milk']], ['Pouring cream', 60, ['milk']], ['Warm custard', 100, ['eggs', 'milk']]),
      'Warm or cold?': one(['Served warm'], ['Served cold']),
      'Extra sauce': upTo(3, ['Chocolate sauce pot', 60, ['milk', 'soya']], ['Caramel sauce pot', 60, ['milk']], ['Strawberry sauce pot', 60]),
      'Add a syrup': upTo(1, ['Vanilla syrup', 50], ['Caramel syrup', 50], ['Hazelnut syrup', 50, ['tree_nuts']]),
    },
    dishes: [
      [['Warm or cold?', 'Serve it with'], ['Apple Pie']],
      [['Serve it with'], ['Berry Cheesecake', 'Carrot Cake', 'Chocolate Fudge Cake', 'Red Velvet Cake']],
      [['Warm or cold?', 'Extra sauce'], ['Chocolate Chip Cookies', 'Sugared Doughnuts']],
      [['Extra sauce'], ['Cinnamon Churros']],
      [['On top', 'Extra sauce'], ['Banana Waffle', 'Berry Waffle', 'Strawberry Pancake Stack', 'Fruit and Cream Crepe', 'Strawberry Sundae']],
      [['Add a syrup', 'On top'], ['Hot Chocolate']],
      [['Add a syrup'], ['Iced Coffee']],
    ],
  },
  'ember-and-skewer': {
    questions: {
      'How should we cook it?': one(['Cooked medium'], ['Cooked medium rare'], ['Cooked well done']),
      'Leave anything out?': upTo(4, ['No onion'], ['No pickles'], ['No tomato'], ['No sauce']),
      'Extra dips': upTo(4, ['Hummus pot', 120, ['sesame']], ['Garlic yoghurt pot', 60, ['milk']], ['Chilli sauce pot', 60], ['Tahini pot', 60, ['sesame']]),
      'Sauces on the side': sauces,
      'Bigger portion?': goLarge,
    },
    dishes: [
      [['How should we cook it?', 'Choose a sauce', 'On the side'], ['Chargrilled Steak', 'Lamb Chops']],
      [['Choose a sauce', 'On the side', 'Leave anything out?'], ['Chicken Shawarma Wrap', 'Falafel Wrap', 'Lamb Kofta Wrap']],
      [['On the side', 'Extra dips'], ['Whole Grilled Sea Bass']],
      [['Extra dips'], ['Falafel', 'Grilled Halloumi', 'Warm Flatbread', 'Stuffed Vine Leaves']],
      [['Bigger portion?', 'Sauces on the side'], ['Skin-on Fries']],
    ],
  },
  'leaf-and-grain': {
    questions: {
      'How would you like the dressing?': one(['Dressing mixed in'], ['Dressing on the side'], ['No dressing']),
      'Bread with it?': one(['With sourdough bread', 0, ['cereals_gluten']], ['No bread']),
      'Add to it': upTo(3, ['Poached egg', 120, ['eggs']], ['Smoked salmon', 280, ['fish']], ['Chilli flakes']),
      'Leave anything out?': upTo(4, ['No bacon'], ['No egg'], ['No tomato'], ['No mayonnaise']),
      'Finish your bowl': upTo(3, ['Extra granola', 80, ['cereals_gluten', 'tree_nuts']], ['Honey'], ['Peanut butter', 90, ['peanuts']]),
      'Bigger glass?': upTo(1, ['Large glass', 100]),
    },
    dishes: [
      [['How would you like the dressing?', 'Make it more'], ['Chicken Caesar Salad', 'Greek Salad', 'Quinoa and Herb Salad', 'Tuna and Egg Salad', 'Caprese Salad', 'Grilled Chicken Bowl', 'Harvest Bowl', 'Salmon Poke Bowl']],
      [['Bread with it?'], ['Red Lentil Soup (vegan)', 'Roast Pumpkin Soup', 'Roast Tomato Soup']],
      [['Add to it'], ['Avocado Toast']],
      [['Leave anything out?'], ['Club Sandwich']],
      [['Finish your bowl'], ['Berry Acai Bowl']],
      [['Bigger glass?'], ['Berry Smoothie', 'Mango Smoothie', 'Green Smoothie', 'Fresh Orange Juice']],
    ],
  },
};

/** Allergens of the options from the earlier sets. */
const OPTION_ALLERGENS: Record<string, Allergen[]> = {
  'Extra cheese': ['milk'],
  'Extra mozzarella': ['milk'],
  'Garlic mayo': EGG_MUSTARD,
  'Smoky BBQ': ['mustard'],
  'Soured cream': ['milk'],
  'Garlic yoghurt': ['milk'],
  Tahini: ['sesame'],
  'Extra flatbread': ['cereals_gluten'],
  'Grilled halloumi': ['milk'],
  Halloumi: ['milk'],
  'Toasted seeds': ['sesame'],
  'Extra noodles': ['cereals_gluten', 'eggs'],
  'Chilli crunch': ['sesame', 'soya'],
  Chocolate: ['milk', 'soya'],
  'Salted caramel': ['milk'],
  'Whipped cream': ['milk'],
  'Vanilla ice cream': ['milk'],
};

/** An option without any gets its example allergens back: showing too many is safer than too few. */
export async function seedOptionAllergens(prisma: PrismaClient, tenantId: string): Promise<void> {
  for (const [name, allergens] of Object.entries(OPTION_ALLERGENS)) {
    await prisma.modifier.updateMany({ where: { tenantId, name, allergens: { isEmpty: true } }, data: { allergens } });
  }
}

/** Per brand, once: a brand that has one of these questions already keeps what the admin made of them. */
export async function seedChoices(prisma: PrismaClient, tenantId: string): Promise<void> {
  let count = 0;
  for (const [slug, { questions, dishes }] of Object.entries(CHOICES)) {
    const brand = await prisma.brand.findFirst({ where: { tenantId, slug }, select: { id: true, products: { select: { id: true, name: true } }, modifierGroups: { select: { id: true, name: true } } } });
    if (!brand || brand.modifierGroups.some((g) => g.name in questions)) continue;
    await prisma.$transaction(
      async (tx) => {
        const groups = new Map(brand.modifierGroups.map((g) => [g.name, g.id]));
        for (const [name, { min, max, options }] of Object.entries(questions)) {
          const { id: groupId } = await tx.modifierGroup.create({ data: { tenantId, brandId: brand.id, name, minSelect: min, maxSelect: max, sortOrder: groups.size } });
          await tx.modifier.createMany({ data: options.map(([option, priceDeltaPence = 0, allergens = []], sortOrder) => ({ tenantId, groupId, name: option, priceDeltaPence, allergens, sortOrder })) });
          groups.set(name, groupId);
        }
        for (const [asked, names] of dishes) {
          // A question or dish an admin has renamed or removed is skipped.
          const groupIds = asked.flatMap((q) => groups.get(q) ?? []);
          const productIds = brand.products.filter((p) => names.includes(p.name)).map((p) => p.id);
          await tx.productModifierGroup.deleteMany({ where: { tenantId, productId: { in: productIds } } });
          await tx.productModifierGroup.createMany({ data: productIds.flatMap((productId) => groupIds.map((groupId, sortOrder) => ({ tenantId, productId, groupId, sortOrder }))) });
          count += productIds.length;
        }
      },
      { timeout: 60_000 },
    );
  }
  console.log(`Choices: ${count} dishes got new questions.`);
}
