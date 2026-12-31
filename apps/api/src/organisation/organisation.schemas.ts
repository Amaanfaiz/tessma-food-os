import { z } from 'zod';
import { ukPhone } from '../common/uk-phone.js';
import { FoodPhoto, FoodPicture } from '../generated/prisma/enums.js';

/** Input rules for brands and locations. The server is the authority; the web form mirrors them. */
export const uuid = z.uuid('Must be a UUID.');

const name = z.string().trim().min(1, 'Enter a name.').max(120, 'Use 120 characters or fewer.');
const slug = z
  .string()
  .trim()
  .min(2, 'Use at least 2 characters.')
  .max(60, 'Use 60 characters or fewer.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lower-case letters, numbers and single hyphens.');
/** /order/<kitchen>/<brand> shares its place with these pages, so no brand may take their names. */
const RESERVED_BRAND_SLUGS = ['basket', 'checkout', 'orders'];
const brandSlug = slug.refine((s) => !RESERVED_BRAND_SLUGS.includes(s), 'This word is used by the website. Choose another.');
const colour = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #b3261e.')
  .transform((c) => c.toLowerCase());
const postcode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/, 'Enter a UK postcode, like WA14 1AA.');
const timeZone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown time zone.');

const atLeastOneField = (value: object) => Object.values(value).some((v) => v !== undefined);

export const createBrandSchema = z.object({
  companyId: uuid,
  name,
  slug: brandSlug,
  description: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
  primaryColor: colour,
  picture: z.enum(FoodPicture, 'Unknown picture.').nullable().optional(),
  photo: z.enum(FoodPhoto, 'Unknown photo.').nullable().optional(),
});
export const updateBrandSchema = createBrandSchema
  .omit({ companyId: true })
  .partial()
  .extend({ description: z.string().trim().max(500, 'Use 500 characters or fewer.').optional(), isActive: z.boolean().optional() })
  .strict()
  .refine(atLeastOneField, 'Send at least one field to change.');

export const createLocationSchema = z.object({
  companyId: uuid,
  name,
  slug,
  addressLine1: z.string().trim().min(1, 'Enter the first line of the address.').max(160),
  city: z.string().trim().min(1, 'Enter the town or city.').max(80),
  postcode,
  /** Customers read it, so it keeps the spaces it was typed with. Empty = they see no number. */
  phone: z
    .string()
    .trim()
    .max(20, 'Use 20 characters or fewer.')
    .refine((p) => p === '' || ukPhone.safeParse(p).success, 'Enter a UK phone number, like 0161 496 0100.')
    .transform((p) => p.replace(/\s+/g, ' ') || null)
    .nullable()
    .optional(),
  timeZone: timeZone.default('Europe/London'),
});
export const updateLocationSchema = createLocationSchema
  .omit({ companyId: true })
  .partial()
  .extend({ timeZone: timeZone.optional(), isActive: z.boolean().optional() })
  .strict()
  .refine(atLeastOneField, 'Send at least one field to change.');

export const locationBrandsSchema = z.object({
  brandIds: z.array(uuid).max(50).refine((ids) => new Set(ids).size === ids.length, 'Each brand only once.'),
});

export type CreateBrand = z.infer<typeof createBrandSchema>;
export type UpdateBrand = z.infer<typeof updateBrandSchema>;
export type CreateLocation = z.infer<typeof createLocationSchema>;
export type UpdateLocation = z.infer<typeof updateLocationSchema>;
