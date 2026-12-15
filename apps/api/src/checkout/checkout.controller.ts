import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import { checkoutSchema, type CheckoutRequest } from './checkout.schemas.js';
import { CheckoutService, type CustomerOrder } from './checkout.service.js';

/** Guest checkout: the only public write (ADR 0005). Its trail is order_status_events. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  /** 200, not 201: a repeated request answers with the same order. */
  @Post('locations/:locationSlug/orders')
  @HttpCode(200)
  async checkout(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Body({ schema: checkoutSchema }) body: CheckoutRequest,
  ): Promise<{ data: CustomerOrder }> {
    return { data: await this.checkoutService.checkout(tenantSlug, locationSlug, body) };
  }

  @Get('orders/:orderId')
  async getOrder(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
  ): Promise<{ data: CustomerOrder }> {
    return { data: await this.checkoutService.getOrder(tenantSlug, orderId) };
  }
}
