import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../common/api-error.js';
import type { StaffRole } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import type { AuthRequest } from './auth.types.js';
import { IS_PUBLIC, ROLES, TEMPORARY_PASSWORD_OK } from './decorators.js';
import { bearerToken } from './session-token.js';

/** Refused unless a route names them: drivers (ADR 0020) and brand managers (ADR 0045). */
const ONLY_IF_NAMED: StaffRole[] = ['driver', 'brand_manager'];

/**
 * Registered globally: secure by default. Every route needs "Authorization: Bearer <token>" from
 * a live session of an active account, unless marked @Public(). @Roles() then limits by role.
 * Some roles are the other way round: refused unless @Roles() names them, or it is about their own account.
 * Any route with a `:locationId` also needs that kitchen to be one of the person's own (ADR 0009).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthRequest>();
    const token = bearerToken(req.headers.authorization);
    const auth = token ? await this.auth.resolveSession(token) : null;
    if (!auth) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'unauthenticated', 'Sign in to continue.');
    }
    req.auth = auth;

    const ownAccount = this.reflector.getAllAndOverride<boolean>(TEMPORARY_PASSWORD_OK, targets);
    if (auth.mustChangePassword && !ownAccount) {
      throw new ApiError(HttpStatus.FORBIDDEN, 'password_change_required', 'Choose your own password first.');
    }

    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(ROLES, targets);
    if (roles ? !roles.includes(auth.role) : ONLY_IF_NAMED.includes(auth.role) && !ownAccount) {
      throw new ApiError(HttpStatus.FORBIDDEN, 'forbidden', 'Your role does not allow this.');
    }
    // Same answer as a kitchen that doesn't exist, as for another tenant's.
    const { locationId } = req.params;
    if (auth.locationIds && typeof locationId === 'string' && !auth.locationIds.includes(locationId)) {
      throw ApiError.notFound('Location');
    }
    return true;
  }
}
