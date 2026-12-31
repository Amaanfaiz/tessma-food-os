import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { CustomersService } from '../customers/customers.service.js';
import type { PricedBasket } from './basket-pricing.js';
import { BasketService } from './basket.service.js';
import { basketSchema, slug, type BasketRequest } from './storefront.schemas.js';
import { StorefrontService, type StorefrontInfo, type StorefrontMenu } from './storefront.service.js';

/** Customer-facing, read-only and public: no personal data, nothing internal. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug')
export class StorefrontController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly basket: BasketService,
    private readonly customers: CustomersService,
  ) {}

  @Get()
  async getStorefront(@Param('tenantSlug', { schema: slug }) tenantSlug: string): Promise<{ data: StorefrontInfo }> {
    return { data: await this.storefront.getStorefront(tenantSlug) };
  }

  @Get('locations/:locationSlug/popular')
  async getPopular(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
  ): Promise<{ data: string[] }> {
    return { data: await this.storefront.getPopular(tenantSlug, locationSlug) };
  }

  @Get('locations/:locationSlug/brands/:brandSlug/menu')
  async getMenu(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Param('brandSlug', { schema: slug }) brandSlug: string,
  ): Promise<{ data: StorefrontMenu }> {
    return { data: await this.storefront.getMenu(tenantSlug, locationSlug, brandSlug) };
  }

  /**
   * Prices a basket for one kitchen. POST because the basket is a request body, but nothing is
   * written: the answer is the server's price, with a problem on any line that can't be ordered.
   * With a customer's token it includes their loyalty offer and points.
   */
  @Post('locations/:locationSlug/basket')
  @HttpCode(200)
  async priceBasket(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Body({ schema: basketSchema }) body: BasketRequest,
    @Headers('authorization') authorization?: string,
  ): Promise<{ data: PricedBasket }> {
    const customer = await this.customers.resolve(tenantSlug, authorization);
    return { data: await this.basket.price(tenantSlug, locationSlug, body, customer?.customerId ?? null) };
  }
}
