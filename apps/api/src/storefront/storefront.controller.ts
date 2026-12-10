import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import type { PricedBasket } from './basket-pricing.js';
import { BasketService } from './basket.service.js';
import { basketSchema, slug, type BasketRequest } from './storefront.schemas.js';
import { StorefrontService, type StorefrontInfo, type StorefrontMenu } from './storefront.service.js';

/** Customer-facing, read-only and public: no sign-in, no personal data, nothing internal. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug')
export class StorefrontController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly basket: BasketService,
  ) {}

  @Get()
  async getStorefront(@Param('tenantSlug', { schema: slug }) tenantSlug: string): Promise<{ data: StorefrontInfo }> {
    return { data: await this.storefront.getStorefront(tenantSlug) };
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
   */
  @Post('locations/:locationSlug/basket')
  @HttpCode(200)
  async priceBasket(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Body({ schema: basketSchema }) body: BasketRequest,
  ): Promise<{ data: PricedBasket }> {
    return { data: await this.basket.price(tenantSlug, locationSlug, body) };
  }
}
