import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../common/api-error.js';
import type { StaffRole } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import type { AuthRequest } from './auth.types.js';
import { IS_PUBLIC, ROLES } from './decorators.js';
import { bearerToken } from './session-token.js';

/**
 * Registered globally: secure by default. Every route needs "Authorization: Bearer <token>" from
 * a live session of an active account, unless marked @Public(). @Roles() then limits by role.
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

    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(auth.role)) {
      throw new ApiError(HttpStatus.FORBIDDEN, 'forbidden', 'Your role does not allow this.');
    }
    return true;
  }
}
