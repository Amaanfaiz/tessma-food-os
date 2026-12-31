import { z } from 'zod';
import { Allergen, Diet, FoodPhoto, FoodPicture, Spice } from '../generated/prisma/enums.js';

/** Input rules for the menu. The database repeats the money and selection rules as CHECKs. */
export const uuid = z.uuid('Must be a UUID.');

export const MAX_PRICE_PENCE = 100_000; // £1,000: a typo guard, not a business rule
export const MAX_DELTA_PENCE = 10_000;

const name = (max: number) => z.string().trim().min(1, 'Enter a name.').max(max, `Use ${max} characters or fewer.`);
export const pence = (max: number) =>
  z
    .number('Enter an amount in pence.')
    .int('Use whole pence.')
    .min(0, 'Can’t be negative.')
    .max(max, `Must be at most ${max} pence.`);
const sortOrder = z.number().int().min(0).max(10_000);
const description = z.string().trim().max(500, 'Use 500 characters or fewer.');
const unique = <T>(list: T[]) => new Set(list).size === list.length;
const atLeastOne = (value: object) => Object.values(value).some((v) => v !== undefined);

const allergens = z.array(z.enum(Allergen, 'Unknown allergen.')).refine(unique, 'List each allergen once.');
/** Only what somebody has confirmed. Empty takes a diet or level away again. A vegan dish is stored as vegetarian too. */
const diets = z
  .array(z.enum(Diet, 'Unknown diet.'))
  .refine(unique, 'List each diet once.')
  .transform((list): Diet[] => (list.includes('vegan') && !list.includes('vegetarian') ? ['vegetarian', ...list] : list));
const spice = z.array(z.enum(Spice, 'Unknown level.')).refine(unique, 'List each level once.');
const picture = z.enum(FoodPicture, 'Unknown picture.').nullable().optional();
const photo = z.enum(FoodPhoto, 'Unknown photo.').nullable().optional();
const groupIds = z.array(uuid).max(10, 'At most 10 option groups.').refine(unique, 'List each option group once.');
const CONFIRM = 'Confirm the allergens have been checked against the recipe.';

export const createTaxRateSchema = z
  .object({
    name: name(60),
    rateBps: z.number().int('Use whole basis points.').min(0).max(10_000, 'At most 10000 (100%).'),
  })
  .strict();

export const createCategorySchema = z.object({ name: name(80), sortOrder: sortOrder.default(0) }).strict();
export const updateCategorySchema = z
  .object({ name: name(80).optional(), sortOrder: sortOrder.optional() })
  .strict()
  .refine(atLeastOne, 'Send at least one field to change.');

/**
 * Allergens are never guessed or defaulted: creating a product requires the full list (empty means
 * "none") and an explicit confirmation, and so does every change to the list (rule 7).
 */
export const createProductSchema = z
  .object({
    categoryId: uuid,
    name: name(120),
    description: description.default(''),
    pricePence: pence(MAX_PRICE_PENCE),
    taxRateId: uuid,
    allergens,
    allergensConfirmed: z.literal(true, CONFIRM),
    diets: diets.default([]),
    spice: spice.default([]),
    picture,
    photo,
    isAvailable: z.boolean().default(true),
    sortOrder: sortOrder.default(0),
    modifierGroupIds: groupIds.default([]),
  })
  .strict();

export const updateProductSchema = z
  .object({
    categoryId: uuid.optional(),
    name: name(120).optional(),
    description: description.optional(),
    pricePence: pence(MAX_PRICE_PENCE).optional(),
    taxRateId: uuid.optional(),
    allergens: allergens.optional(),
    allergensConfirmed: z.literal(true, CONFIRM).optional(),
    diets: diets.optional(),
    spice: spice.optional(),
    picture,
    photo,
    isAvailable: z.boolean().optional(),
    sortOrder: sortOrder.optional(),
    modifierGroupIds: groupIds.optional(),
  })
  .strict()
  .refine((v) => atLeastOne({ ...v, allergensConfirmed: undefined }), 'Send at least one field to change.')
  .refine((v) => v.allergens === undefined || v.allergensConfirmed === true, { message: CONFIRM, path: ['allergensConfirmed'] });

/** An option's allergens follow the dish's rule: never guessed, and confirmed whenever a list is sent (ADR 0031). */
const CONFIRMED = { message: CONFIRM, path: ['allergensConfirmed'] };
const isConfirmed = (v: { allergens?: unknown; allergensConfirmed?: true }) => v.allergens === undefined || v.allergensConfirmed === true;
const optionAllergens = { allergens: allergens.optional(), allergensConfirmed: z.literal(true, CONFIRM).optional() };
const modifierInput = z.object({ name: name(80), priceDeltaPence: pence(MAX_DELTA_PENCE).default(0), ...optionAllergens }).strict();
const selection = z.number().int('Use a whole number.').min(0).max(20);
const MIN_MAX = { message: 'The minimum can’t be more than the maximum.', path: ['minSelect'] };

export const createModifierGroupSchema = z
  .object({
    name: name(80),
    minSelect: selection.default(0),
    maxSelect: selection.min(1, 'Allow at least 1 choice.').default(1),
    sortOrder: sortOrder.default(0),
    modifiers: z.array(modifierInput.refine(isConfirmed, CONFIRMED)).max(30).default([]),
  })
  .strict()
  .refine((v) => v.minSelect <= v.maxSelect, MIN_MAX);

export const updateModifierGroupSchema = z
  .object({
    name: name(80).optional(),
    minSelect: selection.optional(),
    maxSelect: selection.min(1, 'Allow at least 1 choice.').optional(),
    sortOrder: sortOrder.optional(),
  })
  .strict()
  .refine(atLeastOne, 'Send at least one field to change.');

/** Without sortOrder, a new option goes to the end of its group. */
export const createModifierSchema = modifierInput.extend({ sortOrder: sortOrder.optional() }).strict().refine(isConfirmed, CONFIRMED);
export const updateModifierSchema = z
  .object({
    name: name(80).optional(),
    priceDeltaPence: pence(MAX_DELTA_PENCE).optional(),
    ...optionAllergens,
    isAvailable: z.boolean().optional(),
    sortOrder: sortOrder.optional(),
  })
  .strict()
  .refine((v) => atLeastOne({ ...v, allergensConfirmed: undefined }), 'Send at least one field to change.')
  .refine(isConfirmed, CONFIRMED);

export { MIN_MAX };
export type CreateTaxRate = z.infer<typeof createTaxRateSchema>;
export type CreateCategory = z.infer<typeof createCategorySchema>;
export type UpdateCategory = z.infer<typeof updateCategorySchema>;
export type CreateProduct = z.infer<typeof createProductSchema>;
export type UpdateProduct = z.infer<typeof updateProductSchema>;
export type CreateModifierGroup = z.infer<typeof createModifierGroupSchema>;
export type UpdateModifierGroup = z.infer<typeof updateModifierGroupSchema>;
export type CreateModifier = z.infer<typeof createModifierSchema>;
export type UpdateModifier = z.infer<typeof updateModifierSchema>;
