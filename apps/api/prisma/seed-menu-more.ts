/** SYNTHETIC: many more dishes for every brand. Names, prices and allergens are invented. */
import type { Extras } from './seed-extras.js';

const TOPPINGS = ['Choose a size', 'Extra toppings'];

export const MORE_DISHES: Extras = {
  label: 'More dishes',
  brands: [],
  kitchens: [],
  alsoAt: {},
  menus: [
    {
      brand: 'bunmob',
      groups: [],
      categories: {
        Burgers: [
          ['Bacon Stack', 'Beef patty, crisp streaky bacon, cheese, house sauce.', 995, ['cereals_gluten', 'milk', 'mustard', 'sesame'], ['Extras']],
          ['Crispy Fish Burger', 'Breaded white fish, slaw, tartare sauce.', 895, ['cereals_gluten', 'eggs', 'fish', 'mustard', 'sesame']],
          ['Grilled Chicken Burger', 'Chargrilled breast, lettuce, tomato, garlic mayo.', 875, ['cereals_gluten', 'eggs', 'mustard', 'sesame'], ['Extras']],
          ['Classic Hot Dog', 'Smoked sausage, ketchup and mustard in a soft roll.', 695, ['cereals_gluten', 'mustard']],
        ],
        Sides: [
          ['Mozzarella Sticks', 'Five, with tomato dip.', 495, ['cereals_gluten', 'milk']],
          ['Sweet Potato Fries', 'With smoked salt.', 395, []],
          ['Potato Wedges', 'Skin on, herbs and garlic.', 345, []],
        ],
        Drinks: [
          ['Vanilla Shake', 'Thick, made with ice cream.', 445, ['milk']],
          ['Peach Iced Tea', 'Brewed here, served over ice.', 295, []],
        ],
      },
    },
    {
      brand: 'chickwave',
      groups: [],
      categories: {
        Chicken: [
          ['Popcorn Chicken', 'Bite-size pieces in a peppery crumb.', 595, ['cereals_gluten', 'eggs', 'milk'], ['Choose a dip']],
          ['Buffalo Wings', 'Eight wings in hot sauce, with a cool dip.', 825, ['cereals_gluten', 'eggs', 'milk'], ['How hot?']],
          ['Chicken Nuggets', 'Nine, made from whole breast.', 545, ['cereals_gluten', 'eggs'], ['Choose a dip']],
          ['Whole Roast Chicken', 'For sharing, with pan juices.', 1695, [], ['How hot?']],
          ['Chicken and Waffles', 'Fried chicken on a warm waffle with maple syrup.', 995, ['cereals_gluten', 'eggs', 'milk']],
        ],
        'Burgers and wraps': [['Grilled Chicken Burger', 'Chargrilled breast, lettuce, tomato, garlic mayo.', 845, ['cereals_gluten', 'eggs', 'mustard', 'sesame'], ['How hot?']]],
        Sides: [
          ['House Slaw', 'Cabbage, carrot, light mustard mayo.', 250, ['eggs', 'mustard']],
          ['Garden Salad', 'Leaves, tomato, cucumber, lemon dressing.', 325, []],
          ['Yellow Rice', 'With turmeric and peppers.', 295, []],
        ],
        Drinks: [['Peach Iced Tea', 'Brewed here, served over ice.', 295, []]],
      },
    },
    {
      brand: 'biryanism',
      groups: [],
      categories: {
        Biryani: [['Egg Biryani', 'Boiled eggs, browned onions, green chilli.', 945, ['eggs', 'milk'], ['Choose a size']]],
        Curries: [
          ['Chicken Tikka Masala', 'Grilled chicken in a creamy tomato sauce.', 1075, ['milk', 'tree_nuts'], ['Choose your rice']],
          ['Saag Paneer', 'Spinach, paneer, garlic and cream.', 945, ['milk'], ['Choose your rice']],
          ['Coconut Fish Curry', 'White fish, coconut, curry leaf and tamarind.', 1195, ['fish', 'mustard'], ['Choose your rice']],
          ['King Prawn Curry', 'Prawns in a ginger and tomato sauce.', 1245, ['crustaceans'], ['Choose your rice']],
          ['Yellow Dal (vegan)', 'Lentils finished with cumin and garlic.', 695, ['mustard'], ['Choose your rice']],
        ],
        Breads: [
          ['Plain Roti', 'Two, from wholemeal flour.', 225, ['cereals_gluten']],
          ['Flaky Paratha', 'Layered and pan-fried.', 295, ['cereals_gluten', 'milk']],
        ],
        Sides: [
          ['Vegetable Samosas', 'Three, with tamarind chutney.', 445, ['cereals_gluten']],
          ['Tandoori Chicken', 'A quarter, marinated in yoghurt and spices.', 645, ['milk', 'mustard']],
        ],
        Desserts: [['Gulab Jamun', 'Four warm milk dumplings in cardamom syrup.', 425, ['cereals_gluten', 'milk']]],
        Drinks: [['Masala Chai', 'Spiced milk tea.', 275, ['milk']]],
      },
    },
    {
      brand: 'bch',
      groups: [],
      categories: {
        Combos: [
          ['Curry and Rice Box', 'Spiced lentil curry with steamed rice.', 895, ['milk', 'mustard']],
          ['Tandoori Chicken + Rice', 'A quarter chicken, spiced rice, raita.', 1095, ['milk', 'mustard']],
        ],
        Sides: [
          ['Popcorn Chicken', 'Bite-size pieces in a peppery crumb.', 595, ['cereals_gluten', 'eggs', 'milk']],
          ['Vegetable Samosas', 'Three, with tamarind chutney.', 445, ['cereals_gluten']],
          ['Onion Bhajis', 'Four crisp bhajis with mint chutney.', 425, ['mustard']],
          ['Cucumber Raita', 'Yoghurt, cucumber, mint.', 250, ['milk']],
          ['Yellow Rice', 'With turmeric and peppers.', 295, []],
        ],
        Desserts: [['Gulab Jamun', 'Four warm milk dumplings in cardamom syrup.', 425, ['cereals_gluten', 'milk']]],
        Drinks: [['Mango Lassi', 'Yoghurt and mango, served cold.', 325, ['milk']]],
      },
    },
    {
      brand: 'dough-parade',
      groups: [],
      categories: {
        Pizzas: [
          ['Pineapple and Ham', 'Roast ham, pineapple, mozzarella.', 1095, ['cereals_gluten', 'milk'], TOPPINGS],
          ['Ham and Rocket', 'Air-dried ham, rocket, shaved hard cheese.', 1195, ['cereals_gluten', 'milk'], TOPPINGS],
          ['Mushroom and Thyme', 'Two kinds of mushroom, thyme, creamy base.', 1075, ['cereals_gluten', 'milk'], TOPPINGS],
          ['Folded Calzone', 'Filled with ham, mozzarella and tomato.', 1145, ['cereals_gluten', 'milk']],
        ],
        Pasta: [
          ['Spaghetti Bolognese', 'Slow-cooked beef and tomato sauce.', 995, ['celery', 'cereals_gluten', 'milk']],
          ['Bacon Carbonara', 'Smoked bacon, egg, hard cheese, black pepper.', 1025, ['cereals_gluten', 'eggs', 'milk']],
          ['Beef Lasagne', 'Layers of pasta, beef and white sauce.', 1095, ['celery', 'cereals_gluten', 'eggs', 'milk']],
          ['Green Pesto Pasta', 'Basil, pine nuts and hard cheese.', 945, ['cereals_gluten', 'milk', 'tree_nuts']],
        ],
        Sides: [['Caprese Salad', 'Tomato, mozzarella, basil.', 595, ['milk']]],
        Desserts: [['Tiramisu', 'Coffee-soaked sponge, mascarpone, cocoa.', 545, ['cereals_gluten', 'eggs', 'milk']]],
      },
    },
    {
      brand: 'noodle-harbour',
      groups: [],
      categories: {
        Noodles: [['Singapore Noodles', 'Thin noodles, prawns, egg, mild curry spice.', 975, ['cereals_gluten', 'crustaceans', 'eggs', 'soya'], ['Make it a feast']]],
        'Soups and curries': [
          ['Beef Pho', 'Clear broth, rice noodles, beef, herbs, lime.', 1095, ['celery', 'fish', 'soya']],
          ['Thai Green Curry', 'Coconut, green chilli, basil, with jasmine rice.', 1045, ['crustaceans', 'fish'], ['Choose a protein']],
          ['Miso Soup', 'With tofu and spring onion.', 325, ['fish', 'soya']],
        ],
        'Rice bowls': [
          ['Sweet and Sour Chicken', 'Crisp chicken, peppers, pineapple, rice.', 995, ['cereals_gluten', 'eggs', 'soya']],
          ['Egg Fried Rice', 'With peas and spring onion.', 445, ['eggs', 'soya']],
        ],
        'Small plates': [
          ['Pork Bao Buns', 'Two soft buns, slow-cooked pork, cucumber.', 725, ['cereals_gluten', 'milk', 'sesame', 'soya']],
          ['Mixed Sushi Rolls', 'Eight pieces, with soy and pickled ginger.', 895, ['cereals_gluten', 'crustaceans', 'fish', 'sesame', 'soya']],
          ['Salted Edamame', 'Steamed, with sea salt.', 395, ['soya']],
        ],
        Drinks: [['Milk Bubble Tea', 'Black tea, milk and chewy pearls.', 445, ['milk']]],
      },
    },
    {
      brand: 'sugar-lane',
      groups: [],
      categories: {
        'Cakes and bakes': [
          ['Red Velvet Cake', 'A tall slice with cream cheese icing.', 545, ['cereals_gluten', 'eggs', 'milk']],
          ['Chocolate Fudge Cake', 'With warm chocolate sauce.', 545, ['cereals_gluten', 'eggs', 'milk', 'soya']],
          ['Carrot Cake', 'Walnuts, spice and soft cheese icing.', 525, ['cereals_gluten', 'eggs', 'milk', 'tree_nuts']],
          ['Apple Pie', 'Warm, with vanilla ice cream.', 545, ['cereals_gluten', 'eggs', 'milk']],
          ['Sugared Doughnuts', 'Three ring doughnuts.', 425, ['cereals_gluten', 'eggs', 'milk', 'soya']],
          ['Box of Macarons', 'Five, in mixed flavours.', 695, ['eggs', 'milk', 'tree_nuts']],
        ],
        'Pancakes and sundaes': [
          ['Strawberry Pancake Stack', 'Five pancakes, strawberries, syrup.', 725, ['cereals_gluten', 'eggs', 'milk'], ['On top']],
          ['Fruit and Cream Crepe', 'Thin pancake, berries, cream, chocolate sauce.', 675, ['cereals_gluten', 'eggs', 'milk', 'soya']],
          ['Strawberry Sundae', 'Ice cream, strawberries, chocolate sauce.', 625, ['milk', 'soya'], ['On top']],
          ['Tiramisu', 'Coffee-soaked sponge, mascarpone, cocoa.', 545, ['cereals_gluten', 'eggs', 'milk']],
        ],
        'Hot and iced drinks': [
          ['Hot Chocolate', 'With marshmallows.', 375, ['milk', 'soya']],
          ['Iced Coffee', 'Double shot, milk, ice.', 375, ['milk']],
        ],
      },
    },
    {
      brand: 'casa-cactus',
      groups: [],
      categories: {
        Tacos: [['Pulled Pork Tacos', 'Slow-cooked pork, pickled red onion, coriander.', 925, ['cereals_gluten'], ['Choose a salsa', 'Add extras']]],
        Plates: [
          ['Chicken Fajitas', 'Sizzling chicken and peppers with warm tortillas.', 1295, ['cereals_gluten', 'milk'], ['Choose a salsa', 'Add extras']],
          ['Chicken Enchiladas', 'Rolled tortillas baked in chilli sauce with cheese.', 1095, ['cereals_gluten', 'milk'], ['Add extras']],
          ['Chilli con Carne', 'Beef, beans and dark chocolate, with soured cream.', 995, ['milk', 'soya'], ['Add extras']],
        ],
        Sides: [
          ['Street Corn', 'Chargrilled, with lime mayo, cheese and chilli.', 425, ['eggs', 'milk', 'mustard']],
          ['Spiced Rice', 'With tomato, peas and herbs.', 325, []],
          ['Chips and Three Salsas', 'Warm tortilla chips with three dips.', 525, []],
        ],
        Drinks: [
          ['Lime Cooler', 'Fresh lime, mint, sparkling water.', 325, []],
          ['Peach Iced Tea', 'Brewed here, served over ice.', 295, []],
        ],
      },
    },
    {
      brand: 'ember-and-skewer',
      groups: [],
      categories: {
        'From the grill': [
          ['Lamb Chops', 'Four, marinated in garlic and rosemary.', 1695, ['cereals_gluten', 'milk'], ['Choose a sauce', 'On the side']],
          ['Chargrilled Steak', 'Sliced sirloin, sea salt, green herbs.', 1795, ['cereals_gluten', 'milk'], ['Choose a sauce', 'On the side']],
          ['Whole Grilled Sea Bass', 'Lemon, thyme, olive oil.', 1595, ['fish'], ['On the side']],
          ['Shawarma Rice Plate', 'Spiced chicken, rice, salad and lemon.', 1145, ['milk', 'sesame'], ['Choose a sauce', 'On the side']],
        ],
        'Small plates': [
          ['Grilled Halloumi', 'Chargrilled slices with honey.', 595, ['milk']],
          ['Smoky Aubergine Dip', 'Fire-roasted aubergine, tahini, garlic.', 475, ['sesame']],
          ['Tabbouleh', 'Parsley, tomato, bulgur wheat, lemon.', 445, ['cereals_gluten']],
          ['Stuffed Vine Leaves', 'Six, with rice and herbs.', 475, []],
          ['Baked Eggs in Tomato', 'Peppers, cumin and soft eggs in the pan.', 795, ['eggs']],
          ['Warm Flatbread', 'Two, straight from the grill.', 225, ['cereals_gluten']],
        ],
        Drinks: [['Fresh Mint Tea', 'A pot for one.', 275, []]],
      },
    },
    {
      brand: 'leaf-and-grain',
      groups: [],
      categories: {
        Salads: [
          ['Tuna and Egg Salad', 'Tuna, soft egg, radish, green beans.', 975, ['eggs', 'fish', 'mustard'], ['Make it more']],
          ['Quinoa and Herb Salad', 'Quinoa, chickpeas, leaves, lemon.', 845, [], ['Make it more']],
          ['Caprese Salad', 'Tomato, mozzarella, basil.', 695, ['milk'], ['Make it more']],
        ],
        Bowls: [
          ['Grilled Chicken Bowl', 'Chicken, avocado, tomato, sweetcorn, grains.', 1045, ['cereals_gluten', 'mustard'], ['Make it more']],
          ['Berry Acai Bowl', 'Blended acai, berries, coconut, granola.', 795, ['cereals_gluten', 'tree_nuts']],
          ['Fresh Fruit Salad', 'Cut every morning.', 495, []],
        ],
        'Toasts and sandwiches': [
          ['Avocado Toast', 'Sourdough, avocado, seeds.', 675, ['cereals_gluten', 'sesame']],
          ['Club Sandwich', 'Chicken, bacon, egg, tomato, toasted bread.', 895, ['cereals_gluten', 'eggs', 'mustard']],
        ],
        Soups: [
          ['Roast Pumpkin Soup', 'With thyme and a swirl of cream.', 595, ['celery', 'milk']],
          ['Red Lentil Soup (vegan)', 'Lentils, carrot, cumin.', 565, ['celery']],
        ],
        'Smoothies and drinks': [
          ['Berry Smoothie', 'Strawberry, raspberry, banana.', 425, []],
          ['Green Smoothie', 'Spinach, apple, cucumber, lime.', 425, []],
          ['Fresh Orange Juice', 'Pressed to order.', 375, []],
        ],
      },
    },
  ],
};
