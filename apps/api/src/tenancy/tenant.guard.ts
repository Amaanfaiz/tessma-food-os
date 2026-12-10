import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const TENANT_HEADER = 'x-tenant-id';

const tenantIdSchema = z.uuid();

export type TenantRequest = Request & { tenantId?: string };

/**
 * Resolves the tenant for every tenant-scoped route.
 *
 * PHASE 1 ONLY: the tenant comes from the X-Tenant-Id header, which is NOT security: anyone can
 * send any id. Staff sign-in (Day 4) replaces this with the tenant from the signed-in user's
 * session. Isolation is still enforced: services filter every query by this tenant id, and the
 * database's composite foreign keys refuse cross-tenant links.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TenantRequest>();
    const raw = req.headers[TENANT_HEADER];
    if (typeof raw !== 'string' || raw === '') {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'tenant_required', `Send the ${TENANT_HEADER} header.`);
    }
    if (!tenantIdSchema.safeParse(raw).success) {
      throw new ApiError(HttpStatus.BAD_REQUEST, 'tenant_required', `${TENANT_HEADER} must be a UUID.`);
    }
    const tenant = await this.prisma.tenant.findUnique({ where: { id: raw }, select: { id: true } });
    if (!tenant) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'tenant_not_found', 'Tenant not found.');
    }
    req.tenantId = tenant.id;
    return true;
  }
}
