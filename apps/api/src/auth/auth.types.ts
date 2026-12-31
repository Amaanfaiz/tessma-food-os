import type { Request } from 'express';
import type { Prisma } from '../generated/prisma/client.js';
import type { StaffRole } from '../generated/prisma/enums.js';

/** The signed-in member of staff, attached to the request by AuthGuard. */
export interface AuthContext {
  sessionId: string;
  tenantId: string;
  userId: string;
  role: StaffRole;
  /** The kitchens this person may open; null = all of the tenant's (admins only). */
  locationIds: string[] | null;
  /** The only brand this person may see, in their one kitchen; null = every brand (all but brand managers). */
  brandId: string | null;
  /** Signed in with a temporary password: only choosing their own is allowed. */
  mustChangePassword: boolean;
}

/** Order filter: the signed-in person's tenant and kitchens (ADR 0009). */
export const ownOrders = ({ tenantId, locationIds }: AuthContext) =>
  ({ tenantId, ...(locationIds ? { locationId: { in: locationIds } } : {}) }) satisfies Prisma.OrderWhereInput;

export type AuthRequest = Request & { auth?: AuthContext };

export interface StaffUserDto {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}
