import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { CustomersService } from '../customers/customers.service.js';
import { ORDER_KEY_HEADER } from '../orders/order-owner.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import { checkoutSchema, type CheckoutRequest } from './checkout.schemas.js';
import { CheckoutService, type CheckoutResult, type CustomerOrder } from './checkout.service.js';

/** Guest checkout, a public write (ADR 0005). Its trail is order_status_events. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug')
export class CheckoutController {
  constructor(
    private readonly checkoutService: CheckoutService,
    private readonly customers: CustomersService,
  ) {}

  /**
   * 200, not 201: a repeated request answers with the same order. With a customer's token the order is
   * kept with their account; without one, or once it has expired, it is a guest order.
   */
  @Post('locations/:locationSlug/orders')
  @HttpCode(200)
  async checkout(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Body({ schema: checkoutSchema }) body: CheckoutRequest,
    @Headers('authorization') authorization?: string,
  ): Promise<{ data: CheckoutResult }> {
    const customer = await this.customers.resolve(tenantSlug, authorization);
    return { data: await this.checkoutService.checkout(tenantSlug, locationSlug, body, customer?.customerId ?? null) };
  }

  /** With the checkout's key, or the session of the account that ordered, it also says what they may still do (ADR 0041). */
  @Get('orders/:orderId')
  async getOrder(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Headers(ORDER_KEY_HEADER) key?: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ data: CustomerOrder }> {
    const customer = await this.customers.resolve(tenantSlug, authorization);
    return { data: await this.checkoutService.getOrder(tenantSlug, orderId, { key: key ?? null, customerId: customer?.customerId ?? null }) };
  }
}
