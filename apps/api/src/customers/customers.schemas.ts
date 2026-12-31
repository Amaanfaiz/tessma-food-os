import { z } from 'zod';
import { PASSWORD_MAX, PASSWORD_MIN } from '../auth/password.js';
import { customerName } from '../checkout/checkout.schemas.js';
import { ukPhone } from '../common/uk-phone.js';
import { uuid } from '../organisation/organisation.schemas.js';

const email = z.string().trim().max(254, 'Email is too long.').pipe(z.email('Enter a valid email address.'));
const currentPassword = z.string().min(1, 'Enter your password.').max(PASSWORD_MAX, 'Password is too long.');
const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`);

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const birthday = z
  .strictObject({ day: z.int('Choose a day.').min(1, 'Choose a day.').max(31, 'Choose a day.'), month: z.int('Choose a month.').min(1, 'Choose a month.').max(12, 'Choose a month.') })
  .refine((b) => b.day <= DAYS_IN_MONTH[b.month - 1], { path: ['day'], message: 'That month has fewer days.' });

/** Which boxes are ticked, and which wording was next to them (GET …/account/offer-wording). */
export const offersSchema = z.strictObject({ version: z.string().max(40), email: z.boolean(), sms: z.boolean() });
export type Offers = z.infer<typeof offersSchema>;

/** No `offers` = no permission: never assumed. */
export const signUpSchema = z.strictObject({ name: customerName, email, password: newPassword, offers: offersSchema.optional() });
export type SignUp = z.infer<typeof signUpSchema>;

export const customerSignInSchema = z.strictObject({ email, password: currentPassword });

/** The whole form: null clears a value. */
export const detailsSchema = z.strictObject({ name: customerName, phone: ukPhone.nullable(), birthday: birthday.nullable() });
export type Details = z.infer<typeof detailsSchema>;

export const customerPasswordSchema = z.strictObject({ currentPassword, newPassword });
export const deleteAccountSchema = z.strictObject({ password: currentPassword });

export const customerOrdersSchema = z.strictObject({
  /** The `nextCursor` of the previous page. */
  cursor: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
export type CustomerOrdersQuery = z.infer<typeof customerOrdersSchema>;
