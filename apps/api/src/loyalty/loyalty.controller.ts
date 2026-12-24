import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles, TenantId } from '../auth/decorators.js';
import { CurrentCustomer, CustomerGuard } from '../customers/customer.guard.js';
import type { CustomerContext } from '../customers/customers.service.js';
import { slug } from '../storefront/storefront.schemas.js';
import { loyaltySchema, type LoyaltyRules, type Perks, type RewardsView } from './loyalty.schemas.js';
import { LoyaltyService } from './loyalty.service.js';

/** The loyalty rules (ADR 0016). Admins only. A change counts from the next order; placed orders keep theirs. */
@ApiTags('loyalty')
@ApiBearerAuth()
@Roles('admin')
@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  async get(@TenantId() tenantId: string): Promise<{ data: LoyaltyRules }> {
    return { data: await this.loyalty.rules(tenantId) };
  }

  @Put()
  async update(@CurrentAuth() auth: AuthContext, @Body({ schema: loyaltySchema }) body: LoyaltyRules): Promise<{ data: LoyaltyRules }> {
    return { data: await this.loyalty.update(auth, body) };
  }
}

/** What joining brings. Public: people read it before they have an account. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/perks')
export class PerksController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  async get(@Param('tenantSlug', { schema: slug }) tenantSlug: string): Promise<{ data: Perks | null }> {
    return { data: await this.loyalty.perks(tenantSlug) };
  }
}

/** Your own points and offers. @Public() switches off the staff guard; CustomerGuard takes its place. */
@ApiTags('customer account')
@ApiBearerAuth()
@Public()
@UseGuards(CustomerGuard)
@Controller('storefront/:tenantSlug/account/rewards')
export class RewardsController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  async get(@CurrentCustomer() customer: CustomerContext): Promise<{ data: RewardsView | null }> {
    return { data: await this.loyalty.view(customer) };
  }
}
