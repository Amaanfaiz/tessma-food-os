/** SYNTHETIC: three more kitchens, three more brands and more dishes for the others. Everything is invented. */
import type { Extras } from './seed-extras.js';

const COLA_AND_LEMONADE: Extras['menus'][number]['categories'][string] = [
  ['Cola 330ml', 'Chilled can.', 150, []],
  ['Sparkling Lemonade 330ml', 'Chilled can.', 150, []],
];
const EVERY_DAY = (opens: number, closes: number) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((day) => [day, [opens, closes] as [number, number]]));

export const MORE: Extras = {
  label: 'More kitchens',
  brands: [
    { id: '00000000-0000-7000-8000-000000000308', slug: 'casa-cactus', name: 'Casa Cactus', description: 'Tacos, burritos and loaded nachos.', primaryColor: '#a63d14' },
    { id: '00000000-0000-7000-8000-000000000309', slug: 'ember-and-skewer', name: 'Ember and Skewer', description: 'Charcoal-grilled skewers, wraps and mezze.', primaryColor: '#7a2e1d' },
    { id: '00000000-0000-7000-8000-00000000030a', slug: 'leaf-and-grain', name: 'Leaf and Grain', description: 'Fresh salads, grain bowls and smoothies.', primaryColor: '#2f6b3a' },
  ],
  alsoAt: { altrincham: ['leaf-and-grain'], riverside: ['casa-cactus'], 'station-road': ['ember-and-skewer'] },
  kitchens: [
    {
      slug: 'market-square',
      name: 'Market Square Kitchen',
      address: ['4 Example Street', 'Warrington', 'WA1 0ZZ'],
      brands: ['casa-cactus', 'bunmob', 'leaf-and-grain', 'sugar-lane'],
      leadMinutes: 20,
      hours: EVERY_DAY(11, 22),
      areas: [{ name: 'Town centre', codes: ['WA1', 'WA2', 'WA4', 'WA5'], feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 }],
    },
    {
      slug: 'quayside',
      name: 'Quayside Kitchen',
      address: ['5 Example Street', 'Salford', 'M50 0ZZ'],
      brands: ['ember-and-skewer', 'biryanism', 'noodle-harbour', 'leaf-and-grain'],
      leadMinutes: 25,
      hours: { ...EVERY_DAY(11, 22), 5: [11, 23], 6: [11, 23] },
      areas: [
        { name: 'Close by', codes: ['M50', 'M5'], feePence: 149, minOrderPence: 1000, minMinutes: 25, maxMinutes: 40 },
        { name: 'Next towns', codes: ['M6', 'M7', 'M30'], feePence: 299, minOrderPence: 1600, minMinutes: 40, maxMinutes: 60 },
      ],
    },
    {
      slug: 'northgate',
      name: 'Northgate Kitchen',
      address: ['6 Example Street', 'Bolton', 'BL1 0ZZ'],
      brands: ['chickwave', 'casa-cactus', 'ember-and-skewer', 'dough-parade', 'bch'],
      leadMinutes: 25,
      hours: EVERY_DAY(12, 22),
      areas: [{ name: 'Town and around', codes: ['BL1', 'BL2', 'BL3', 'BL4'], feePence: 249, minOrderPence: 1400, minMinutes: 30, maxMinutes: 50 }],
    },
  ],
  menus: [
    {
      brand: 'casa-cactus',
      groups: [
        { name: 'Choose a salsa', min: 1, max: 1, options: [['Mild tomato', 0], ['Smoky chipotle', 0], ['Hot green chilli', 0]] },
        { name: 'Add extras', min: 0, max: 3, options: [['Guacamole', 150], ['Soured cream', 80], ['Jalapeños', 60], ['Extra cheese', 100]] },
      ],
      categories: {
        Tacos: [
          ['Chargrilled Beef Tacos', 'Three tacos with chopped steak, white onion, coriander and lime.', 895, ['cereals_gluten'], ['Choose a salsa', 'Add extras']],
          ['Crispy Fish Tacos', 'Battered white fish, tomato, pickled onion, lime cream.', 945, ['cereals_gluten', 'fish', 'milk'], ['Choose a salsa', 'Add extras']],
          ['Lime Prawn Tacos', 'Golden prawns, cucumber salsa, green chilli.', 995, ['cereals_gluten', 'crustaceans'], ['Choose a salsa', 'Add extras']],
          ['Black Bean Tacos (vegan)', 'Black beans, sweetcorn, avocado, pickled cabbage.', 795, ['cereals_gluten'], ['Choose a salsa']],
        ],
        'Burritos and bowls': [
          ['Beef and Bean Burrito', 'Slow-cooked beef, beans, rice and cheese in a toasted tortilla.', 995, ['cereals_gluten', 'milk'], ['Choose a salsa', 'Add extras']],
          ['Chicken Burrito', 'Spiced chicken, peppers, sweetcorn and lime rice.', 945, ['cereals_gluten', 'milk'], ['Choose a salsa', 'Add extras']],
          ['Burrito Bowl', 'Black beans, guacamole, peppers, cheese and soured cream over rice.', 975, ['milk'], ['Choose a salsa']],
          ['Cheese Quesadilla', 'Folded tortilla with melted cheese, guacamole and salsa.', 725, ['cereals_gluten', 'milk'], ['Add extras']],
        ],
        Sides: [
          ['Loaded Nachos', 'Tortilla chips, spiced beef, cheese sauce, jalapeños.', 695, ['milk']],
          ['Chips and Guacamole', 'Warm tortilla chips with crushed avocado and lime.', 475, []],
          ['Cinnamon Churros', 'Sugar-dusted, with chocolate dip.', 495, ['cereals_gluten', 'milk', 'soya']],
        ],
        Drinks: COLA_AND_LEMONADE,
      },
    },
    {
      brand: 'ember-and-skewer',
      groups: [
        { name: 'Choose a sauce', min: 1, max: 1, options: [['Garlic yoghurt', 0], ['Chilli', 0], ['Tahini', 0]] },
        { name: 'On the side', min: 0, max: 2, options: [['Extra flatbread', 120], ['Pickled chillies', 60], ['Grilled halloumi', 250]] },
      ],
      categories: {
        'From the grill': [
          ['Chicken Skewers', 'Marinated thigh over charcoal, with rice and salad.', 1095, ['cereals_gluten', 'milk', 'sesame'], ['Choose a sauce', 'On the side']],
          ['Mixed Grill Plate', 'Lamb kofta, chicken and beef skewers with fries and grilled tomato.', 1595, ['cereals_gluten', 'milk', 'sesame'], ['Choose a sauce', 'On the side']],
        ],
        Wraps: [
          ['Chicken Shawarma Wrap', 'Spiced chicken, pickles and tomato in warm flatbread.', 825, ['cereals_gluten', 'milk', 'sesame'], ['Choose a sauce']],
          ['Lamb Kofta Wrap', 'Minced lamb, parsley, onion and sumac.', 895, ['cereals_gluten', 'milk', 'sesame'], ['Choose a sauce']],
          ['Falafel Wrap', 'Crisp falafel, hummus and pickled cabbage.', 745, ['cereals_gluten', 'milk', 'sesame'], ['Choose a sauce']],
        ],
        'Small plates': [
          ['Falafel', 'Six chickpea and herb falafel with tahini.', 525, ['sesame']],
          ['Hummus and Flatbread', 'Smooth hummus, olive oil, roasted chickpeas.', 495, ['cereals_gluten', 'sesame']],
          ['Skin-on Fries', 'Sea salt.', 295, []],
        ],
        Desserts: [['Pistachio Baklava', 'Four pieces of filo, pistachio and syrup.', 525, ['cereals_gluten', 'milk', 'tree_nuts']]],
        Drinks: COLA_AND_LEMONADE,
      },
    },
    {
      brand: 'leaf-and-grain',
      groups: [{ name: 'Make it more', min: 0, max: 3, options: [['Grilled chicken', 250], ['Halloumi', 250], ['Avocado', 150], ['Toasted seeds', 80]] }],
      categories: {
        Salads: [
          ['Chicken Caesar Salad', 'Cos lettuce, chicken, croutons, hard cheese, creamy dressing.', 925, ['cereals_gluten', 'eggs', 'fish', 'milk', 'mustard'], ['Make it more']],
          ['Greek Salad', 'Feta, black olives, peppers, tomato, oregano.', 825, ['milk'], ['Make it more']],
        ],
        Bowls: [
          ['Salmon Poke Bowl', 'Salmon, edamame, cucumber, mango, seaweed, sushi rice.', 1195, ['cereals_gluten', 'fish', 'sesame', 'soya'], ['Make it more']],
          ['Harvest Bowl', 'Roast sweet potato, spiced chickpeas, avocado, grains, herb yoghurt.', 945, ['cereals_gluten', 'milk'], ['Make it more']],
        ],
        Soups: [['Roast Tomato Soup', 'Slow-roast tomatoes, basil and thyme, with sourdough.', 595, ['celery', 'cereals_gluten']]],
        'Smoothies and drinks': [['Mango Smoothie', 'Mango, orange and banana, blended to order.', 425, []], ...COLA_AND_LEMONADE],
      },
    },
    {
      brand: 'bunmob',
      groups: [],
      categories: {
        Sides: [['Chilli Cheese Fries', 'Beef chilli, melted cheese, spring onion.', 545, ['milk']]],
        Drinks: [
          ['Chocolate Shake', 'Thick, with chocolate sauce and whipped cream.', 475, ['milk', 'soya']],
          ['Strawberry Shake', 'With real strawberries.', 475, ['milk']],
        ],
      },
    },
    {
      brand: 'chickwave',
      groups: [],
      categories: {
        Chicken: [['Sticky BBQ Wings', 'Eight wings, glazed twice in smoky BBQ sauce.', 795, ['cereals_gluten', 'mustard', 'soya']]],
        Sides: [
          ['Classic Fries', 'Sea salt.', 295, []],
          ['Onion Rings', 'Six thick-cut rings in crisp batter.', 395, ['cereals_gluten', 'milk']],
        ],
      },
    },
    {
      brand: 'biryanism',
      groups: [],
      categories: {
        Curries: [['Paneer Butter Masala', 'Paneer in a tomato and butter sauce.', 975, ['milk', 'tree_nuts'], ['Choose your rice']]],
        Sides: [['Chicken Tikka Skewers', 'Two skewers from the grill, with mint chutney.', 695, ['milk', 'mustard']]],
      },
    },
    {
      brand: 'bch',
      groups: [],
      categories: {
        Sides: [
          ['Garlic Naan', 'With garlic and coriander.', 325, ['cereals_gluten', 'milk']],
          ['Sticky BBQ Wings', 'Four wings in smoky BBQ sauce.', 425, ['cereals_gluten', 'mustard', 'soya']],
          ['Spiced Fries', 'Tossed in our house spice mix.', 325, []],
        ],
      },
    },
    {
      brand: 'dough-parade',
      groups: [],
      categories: {
        Sides: [['Mac and Cheese', 'Baked with three cheeses.', 495, ['cereals_gluten', 'milk', 'mustard']]],
        Desserts: [
          ['Chocolate Brownie', 'Three soft squares.', 495, ['cereals_gluten', 'eggs', 'milk', 'soya']],
          ['Berry Cheesecake', 'Baked, with a berry glaze.', 545, ['cereals_gluten', 'eggs', 'milk']],
        ],
      },
    },
    {
      brand: 'noodle-harbour',
      groups: [],
      categories: {
        Noodles: [['House Ramen', 'Rich broth, noodles, soft egg, greens, spring onion.', 1095, ['cereals_gluten', 'eggs', 'sesame', 'soya'], ['Choose a protein']]],
        'Rice bowls': [['Chicken Fried Rice', 'Wok-fried rice, chicken, carrot, spring onion.', 895, ['eggs', 'sesame', 'soya'], ['Make it a feast']]],
      },
    },
    {
      brand: 'sugar-lane',
      groups: [],
      categories: {
        'Cakes and bakes': [
          ['Berry Cheesecake', 'Baked, with a berry glaze and fresh berries.', 545, ['cereals_gluten', 'eggs', 'milk']],
          ['Chocolate Chip Cookies', 'Four, baked every morning.', 395, ['cereals_gluten', 'eggs', 'milk', 'soya']],
          ['Cinnamon Churros', 'Sugar-dusted, with chocolate dip.', 495, ['cereals_gluten', 'milk', 'soya']],
        ],
      },
    },
  ],
};
