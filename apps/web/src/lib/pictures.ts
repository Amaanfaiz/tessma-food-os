/** The drawings a dish or brand can have (public/pictures/food). Keys match the API (Prisma enum), see ADR 0027. */
export const PICTURES = {
  burger: "Burger",
  fries: "Fries",
  onion_rings: "Onion rings",
  chicken_wings: "Chicken wings",
  fried_chicken: "Fried chicken",
  wrap: "Wrap",
  curry: "Curry",
  biryani: "Biryani",
  rice_bowl: "Rice bowl",
  naan: "Naan",
  pizza: "Pizza",
  garlic_bread: "Garlic bread",
  noodles: "Noodles",
  dumplings: "Dumplings",
  spring_rolls: "Spring rolls",
  side_pot: "Side in a pot",
  waffle: "Waffle",
  brownie: "Brownie",
  milkshake: "Milkshake",
  cold_drink: "Cold drink",
} as const;

export type Picture = keyof typeof PICTURES;

/** False for nothing chosen, and for a drawing this version of the site doesn't have. */
export function isPicture(value: string | null | undefined): value is Picture {
  return !!value && Object.hasOwn(PICTURES, value);
}
