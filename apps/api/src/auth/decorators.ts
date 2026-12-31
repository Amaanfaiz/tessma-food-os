import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { StaffRole } from '../generated/prisma/enums.js';
import type { AuthContext, AuthRequest } from './auth.types.js';

export const IS_PUBLIC = 'tessma:isPublic';
export const ROLES = 'tessma:roles';
export const TEMPORARY_PASSWORD_OK = 'tessma:temporaryPasswordOk';

/** Lets a route run without sign-in. Every other route requires a signed-in member of staff. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Limits a route (or controller) to these roles. Without it, admins, managers and kitchen staff may call it, but never drivers or brand managers. Naming brand managers? Then also check `auth.brandId`. */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES, roles);

/** About your own account: open to every role, also with a temporary password. Every other route waits until they choose their own. */
export const TemporaryPasswordOk = () => SetMetadata(TEMPORARY_PASSWORD_OK, true);

function authOf(ctx: ExecutionContext): AuthContext {
  const auth = ctx.switchToHttp().getRequest<AuthRequest>().auth;
  if (!auth) throw new Error('Auth context used on a public route.');
  return auth;
}

/** The signed-in member of staff. */
export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext) => authOf(ctx));

/**
 * The tenant of the signed-in member of staff: the ONLY source of the tenant id. Every service
 * query filters by it (docs/decisions/0002-tenant-isolation.md).
 */
export const TenantId = createParamDecorator((_data: unknown, ctx: ExecutionContext) => authOf(ctx).tenantId);
