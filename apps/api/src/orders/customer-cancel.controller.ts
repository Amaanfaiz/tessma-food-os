import { Body, Controller, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { CustomersService } from '../customers/customers.service.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import { ORDER_KEY_HEADER, type OrderVisitor } from './order-owner.js';
import { askToCancelSchema, type AskToCancel } from './orders.schemas.js';
import { OrdersService } from './orders.service.js';

/** Only for who placed the order: the browser that ordered, or the account (ADR 0041). Anyone else with the link gets 403. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug/orders/:orderId')
export class CustomerCancelController {
  constructor(
    private readonly orders: OrdersService,
    private readonly customers: CustomersService,
  ) {}

  /** Until the kitchen accepts it. Repeating it answers 200. */
  @Post('cancel')
  @HttpCode(200)
  async cancel(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Headers(ORDER_KEY_HEADER) key?: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ data: { cancelled: true } }> {
    await this.orders.cancelByCustomer(tenantSlug, orderId, await this.visitor(tenantSlug, key, authorization));
    return { data: { cancelled: true } };
  }

  /** After that: the kitchen decides. */
  @Post('cancel-request')
  @HttpCode(200)
  async ask(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: askToCancelSchema }) body: AskToCancel,
    @Headers(ORDER_KEY_HEADER) key?: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ data: { asked: true } }> {
    await this.orders.askToCancel(tenantSlug, orderId, await this.visitor(tenantSlug, key, authorization), body);
    return { data: { asked: true } };
  }

  private async visitor(tenantSlug: string, key?: string, authorization?: string): Promise<OrderVisitor> {
    return { key: key ?? null, customerId: (await this.customers.resolve(tenantSlug, authorization))?.customerId ?? null };
  }
}
