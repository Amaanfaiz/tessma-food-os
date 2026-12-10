import type { Request } from 'express';
import type { StaffRole } from '../generated/prisma/enums.js';

/** The signed-in member of staff, attached to the request by AuthGuard. */
export interface AuthContext {
  sessionId: string;
  tenantId: string;
  userId: string;
  role: StaffRole;
}

export type AuthRequest = Request & { auth?: AuthContext };

export interface StaffUserDto {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}
