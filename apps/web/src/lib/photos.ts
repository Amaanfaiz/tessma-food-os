/**
 * The photos a dish or brand can have (public/photos). Keys match the API (Prisma enum), see ADR 0030.
 * `focus` is the part that must stay in view when the photo is cut to a wide or a square shape.
 */
export const PHOTOS = {
  biryani_feast: { label: "Biryani with sides", focus: "50% 42%" },
  lamb_biryani: { label: "Lamb biryani", focus: "50% 50%" },
  chicken_biryani: { label: "Chicken biryani", focus: "55% 45%" },
  prawn_biryani: { label: "Prawn biryani", focus: "52% 45%" },
  paneer_biryani: { label: "Paneer biryani", focus: "50% 50%" },
  smash_burger: { label: "Smash burger", focus: "50% 58%" },
  fried_chicken: { label: "Fried chicken pieces", focus: "50% 50%" },
  pepperoni_pizza: { label: "Pepperoni pizza", focus: "38% 55%" },
  noodles: { label: "Noodles in a bowl", focus: "50% 62%" },
  waffle: { label: "Waffle with berries", focus: "50% 45%" },
  chicken_and_rice: { label: "Chicken with rice", focus: "50% 42%" },
  beef_tacos: { label: "Beef tacos", focus: "50% 50%" },
  fish_tacos: { label: "Fish tacos", focus: "50% 50%" },
  prawn_tacos: { label: "Prawn tacos", focus: "50% 50%" },
  beef_burrito: { label: "Beef burrito", focus: "50% 50%" },
  chicken_burrito: { label: "Chicken burrito", focus: "50% 50%" },
  burrito_bowl: { label: "Burrito bowl", focus: "50% 50%" },
  nachos: { label: "Nachos", focus: "50% 50%" },
  guacamole: { label: "Tortilla chips and guacamole", focus: "50% 50%" },
  churros: { label: "Churros", focus: "50% 50%" },
  quesadilla: { label: "Quesadilla", focus: "50% 50%" },
  chicken_skewers: { label: "Chicken skewers", focus: "50% 50%" },
  mixed_grill: { label: "Mixed grill with fries", focus: "50% 50%" },
  shawarma_wrap: { label: "Shawarma wrap", focus: "50% 50%" },
  falafel: { label: "Falafel", focus: "50% 50%" },
  hummus: { label: "Hummus", focus: "50% 50%" },
  baklava: { label: "Baklava", focus: "50% 50%" },
  caesar_salad: { label: "Caesar salad", focus: "50% 50%" },
  salmon_poke: { label: "Salmon poke bowl", focus: "50% 50%" },
  greek_salad: { label: "Greek salad", focus: "50% 50%" },
  harvest_bowl: { label: "Sweet potato and chickpea bowl", focus: "50% 50%" },
  tomato_soup: { label: "Tomato soup", focus: "50% 50%" },
  mango_smoothie: { label: "Mango smoothie", focus: "50% 50%" },
  fries: { label: "Fries", focus: "50% 50%" },
  onion_rings: { label: "Onion rings", focus: "50% 50%" },
  chicken_wings: { label: "Glazed chicken wings", focus: "50% 50%" },
  chicken_burger: { label: "Crispy chicken burger", focus: "50% 50%" },
  double_burger: { label: "Double cheeseburger", focus: "50% 50%" },
  margherita_pizza: { label: "Margherita pizza", focus: "50% 50%" },
  vegetable_pizza: { label: "Vegetable pizza", focus: "50% 50%" },
  garlic_bread: { label: "Garlic bread", focus: "50% 50%" },
  butter_chicken: { label: "Butter chicken", focus: "50% 50%" },
  naan: { label: "Naan with coriander", focus: "50% 50%" },
  dumplings: { label: "Dumplings", focus: "50% 50%" },
  spring_rolls: { label: "Spring rolls", focus: "50% 50%" },
  katsu_curry: { label: "Chicken katsu curry", focus: "50% 50%" },
  ramen: { label: "Ramen", focus: "50% 50%" },
  brownie: { label: "Brownie", focus: "50% 50%" },
  chocolate_shake: { label: "Chocolate shake", focus: "50% 50%" },
  strawberry_shake: { label: "Strawberry shake", focus: "50% 50%" },
  mango_lassi: { label: "Mango lassi", focus: "50% 50%" },
  lemonade: { label: "Lemonade", focus: "50% 50%" },
  cola: { label: "Glass of cola", focus: "50% 50%" },
  mac_and_cheese: { label: "Mac and cheese", focus: "50% 50%" },
  salmon_rice: { label: "Salmon with rice", focus: "50% 50%" },
  cookies: { label: "Chocolate chip cookies", focus: "50% 50%" },
  cheesecake: { label: "Berry cheesecake", focus: "50% 50%" },
  chickpea_curry: { label: "Chickpea curry", focus: "50% 50%" },
  fried_rice: { label: "Fried rice", focus: "50% 50%" },
  lamb_curry: { label: "Lamb curry", focus: "50% 50%" },
  loaded_fries: { label: "Loaded fries", focus: "50% 50%" },
  bbq_pizza: { label: "BBQ chicken pizza", focus: "50% 50%" },
  chicken_wrap: { label: "Chicken wrap", focus: "50% 50%" },
} as const;

/** Each photo is saved in these widths: `<name>-<width>.webp`. A smaller original is not made larger. */
export const PHOTO_WIDTHS = [480, 960, 1600] as const;

export type Photo = keyof typeof PHOTOS;

/** False for nothing chosen, and for a photo this version of the site doesn't have. */
export function isPhoto(value: string | null | undefined): value is Photo {
  return !!value && Object.hasOwn(PHOTOS, value);
}
