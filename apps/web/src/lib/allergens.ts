/** The 14 allergens UK food law requires to be declared. Keys match the API (Prisma enum). */
export const ALLERGENS = {
  celery: "Celery",
  cereals_gluten: "Cereals containing gluten",
  crustaceans: "Crustaceans",
  eggs: "Eggs",
  fish: "Fish",
  lupin: "Lupin",
  milk: "Milk",
  molluscs: "Molluscs",
  mustard: "Mustard",
  tree_nuts: "Tree nuts",
  peanuts: "Peanuts",
  sesame: "Sesame",
  soya: "Soya",
  sulphites: "Sulphur dioxide and sulphites",
} as const;

export type Allergen = keyof typeof ALLERGENS;

export function allergenLabel(key: string): string {
  return key in ALLERGENS ? ALLERGENS[key as Allergen] : key;
}
