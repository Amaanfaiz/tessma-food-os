import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { createDiscountSchema, updateDiscountSchema, type DiscountSettings, type DiscountView, type NewDiscount } from './discounts.schemas.js';
import { DiscountsService } from './discounts.service.js';

/** Discount codes (ADR 0012). Admins only. Customers use them through the basket and checkout. */
@ApiTags('discounts')
@ApiBearerAuth()
@Roles('admin')
@Controller('discounts')
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  @Get()
  async list(@TenantId() tenantId: string): Promise<{ data: DiscountView[] }> {
    return { data: await this.discounts.list(tenantId) };
  }

  @Get(':discountId')
  async get(@TenantId() tenantId: string, @Param('discountId', { schema: uuid }) discountId: string): Promise<{ data: DiscountView }> {
    return { data: await this.discounts.get(tenantId, discountId) };
  }

  @Post()
  async create(@CurrentAuth() auth: AuthContext, @Body({ schema: createDiscountSchema }) body: NewDiscount): Promise<{ data: DiscountView }> {
    return { data: await this.discounts.create(auth, body) };
  }

  /** Everything but the code itself. There is no delete: orders refer to it, so switch it off. */
  @Put(':discountId')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('discountId', { schema: uuid }) discountId: string,
    @Body({ schema: updateDiscountSchema }) body: DiscountSettings,
  ): Promise<{ data: DiscountView }> {
    return { data: await this.discounts.update(auth, discountId, body) };
  }
}
