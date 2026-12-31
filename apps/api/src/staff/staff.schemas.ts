import { z } from 'zod';
import { StaffRole } from '../generated/prisma/enums.js';
import { uuid } from '../organisation/organisation.schemas.js';

const fields = {
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Use 120 characters or fewer.'),
  role: z.enum(StaffRole, 'Choose a role.'),
  locationIds: z.array(uuid).max(200).refine((ids) => new Set(ids).size === ids.length, 'Each kitchen only once.'),
};
const hasKitchen = (s: { role: StaffRole; locationIds: string[] }) => s.role === 'admin' || s.locationIds.length > 0;
const NO_KITCHEN = { message: 'Choose at least one kitchen.', path: ['locationIds'] };

export const createStaffSchema = z
  .object({
    ...fields,
    email: z.string().trim().toLowerCase().max(254, 'Email is too long.').pipe(z.email('Enter a valid email address.')),
  })
  .strict()
  .refine(hasKitchen, NO_KITCHEN);

/** The whole account at once, except the email: that is who the account belongs to. */
export const updateStaffSchema = z.object({ ...fields, isActive: z.boolean() }).strict().refine(hasKitchen, NO_KITCHEN);

export type CreateStaff = z.infer<typeof createStaffSchema>;
export type UpdateStaff = z.infer<typeof updateStaffSchema>;

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  /** Still has a temporary password. */
  mustChangePassword: boolean;
  /** Kitchens they may open. Empty for admins, who may open all. A manager is only told their own. */
  locationIds: string[];
  /** False: they also work in a kitchen that isn't yours, so an admin has to do it. */
  canChange: boolean;
}
/** The only time a temporary password is shown. */
export interface IssuedPassword {
  staff: StaffAccount;
  temporaryPassword: string;
}
