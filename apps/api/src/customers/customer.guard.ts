import { createParamDecorator, HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { CustomersService, type CustomerContext } from './customers.service.js';

type CustomerRequest = Request & { customer?: CustomerContext };

/**
 * For routes of a signed-in customer (ADR 0015). Those are @Public() only for the STAFF guard; this one
 * needs a live customer session of the shop in the address. A staff token is no good here, nor the reverse.
 */
@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(private readonly customers: CustomersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<CustomerRequest>();
    const { tenantSlug } = req.params;
    const customer = typeof tenantSlug === 'string' ? await this.customers.resolve(tenantSlug, req.headers.authorization) : null;
    if (!customer) throw new ApiError(HttpStatus.UNAUTHORIZED, 'unauthenticated', 'Sign in to continue.');
    req.customer = customer;
    return true;
  }
}

/** The signed-in customer: the only source of the tenant and customer ids in these routes. */
export const CurrentCustomer = createParamDecorator((_data: unknown, ctx: ExecutionContext): CustomerContext => {
  const { customer } = ctx.switchToHttp().getRequest<CustomerRequest>();
  if (!customer) throw new Error('Customer used on a route without CustomerGuard.');
  return customer;
});
