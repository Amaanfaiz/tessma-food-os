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
} as const;

/** Each photo is saved in these widths: `<name>-<width>.webp`. A smaller original is not made larger. */
export const PHOTO_WIDTHS = [480, 960, 1600] as const;

export type Photo = keyof typeof PHOTOS;

/** False for nothing chosen, and for a photo this version of the site doesn't have. */
export function isPhoto(value: string | null | undefined): value is Photo {
  return !!value && Object.hasOwn(PHOTOS, value);
}
