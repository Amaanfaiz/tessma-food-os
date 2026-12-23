import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { searchCustomersSchema, stopOffersSchema, type CustomerDetail, type CustomerPage, type SearchCustomers, type StopOffers } from './customer-list.schemas.js';
import { CustomerListService } from './customer-list.service.js';

/** Admins only, reading too: these are names, phone numbers and email addresses (ADR 0023). */
@ApiTags('customers')
@ApiBearerAuth()
@Roles('admin')
@Controller('customers')
export class CustomerListController {
  constructor(private readonly customers: CustomerListService) {}

  /** A POST, although it only reads: a name or phone number in a web address ends up in logs and histories. */
  @Post('search')
  @HttpCode(200)
  async search(@TenantId() tenantId: string, @Body({ schema: searchCustomersSchema }) body: SearchCustomers): Promise<{ data: CustomerPage }> {
    return { data: await this.customers.search(tenantId, body) };
  }

  @Get(':customerId')
  async get(@TenantId() tenantId: string, @Param('customerId', { schema: uuid }) customerId: string): Promise<{ data: CustomerDetail }> {
    return { data: await this.customers.get(tenantId, customerId) };
  }

  @Post(':customerId/stop-offers')
  @HttpCode(200)
  async stopOffers(
    @CurrentAuth() auth: AuthContext,
    @Param('customerId', { schema: uuid }) customerId: string,
    @Body({ schema: stopOffersSchema }) body: StopOffers,
  ): Promise<{ data: CustomerDetail }> {
    return { data: await this.customers.stopOffers(auth, customerId, body) };
  }
}
