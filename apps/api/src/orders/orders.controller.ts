import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import { sendMessageSchema, type NewMessage } from '../messages/messages.schemas.js';
import { uuid } from '../organisation/organisation.schemas.js';
import {
  acceptSchema,
  autoAcceptSchema,
  delaySchema,
  cancelSchema,
  listOrdersSchema,
  paySchema,
  prepSchema,
  undoSchema,
  type Accept,
  type AutoAccept,
  type Delay,
  type Cancel,
  type KitchenBoard,
  type KitchenOrder,
  type ListOrders,
  type OrderDetail,
  type OrderSummary,
  type Pay,
  type PrepChange,
  type Undo,
} from './orders.schemas.js';
import { OrdersService } from './orders.service.js';

/**
 * Admins and kitchen staff may move an order along: that is the kitchen's job, so these writes are the
 * exception to "writes are admin only" (ADR 0006). Repeating a step that is done answers 200.
 */
@ApiTags('orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  async list(
    @CurrentAuth() auth: AuthContext,
    @Query({ schema: listOrdersSchema }) query: ListOrders,
  ): Promise<{ data: { orders: OrderSummary[]; nextCursor: string | null } }> {
    return { data: await this.orders.list(auth, query) };
  }

  @Get('orders/:orderId')
  async detail(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: OrderDetail }> {
    return { data: await this.orders.detail(auth, orderId) };
  }

  @Get('locations/:locationId/kitchen-board')
  async board(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: KitchenBoard }> {
    return { data: await this.orders.board(tenantId, locationId) };
  }

  /** The kitchen's own staff may switch it too: they see how busy it is (ADR 0032). */
  @Roles('admin', 'manager', 'kitchen')
  @Put('locations/:locationId/auto-accept')
  async setAutoAccept(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: autoAcceptSchema }) { on }: AutoAccept,
  ): Promise<{ data: { autoAccept: boolean } }> {
    return { data: await this.orders.setAutoAccept(auth, locationId, on) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/accept')
  async accept(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: acceptSchema }) body: Accept,
  ): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.accept(auth, orderId, body) };
  }

  /** Not on /messages: that is the customer and their driver. */
  @HttpCode(200)
  @Roles('admin', 'manager', 'kitchen')
  @Post('orders/:orderId/kitchen-messages')
  async messageCustomer(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: sendMessageSchema }) body: NewMessage,
  ): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.messageCustomer(auth, orderId, body) };
  }

  /** For the kitchen, like messages: a driver can't change what the kitchen promises. */
  @Roles('admin', 'manager', 'kitchen')
  @Put('orders/:orderId/delay')
  async delay(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: delaySchema }) body: Delay,
  ): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.delay(auth, orderId, body) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/prep')
  async prep(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: prepSchema }) body: PrepChange,
  ): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.prep(auth, orderId, body) };
  }

  /** Sent out by the kitchen itself. Delivery orders only; drivers use /v1/driver. */
  @HttpCode(200)
  @Post('orders/:orderId/send-out')
  async sendOut(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.sendOut(auth, orderId) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/complete')
  async complete(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.complete(auth, orderId) };
  }

  /** For a phone order that is paid when it is collected. */
  @HttpCode(200)
  @Post('orders/:orderId/payment')
  async pay(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: paySchema }) body: Pay,
  ): Promise<{ data: OrderDetail }> {
    return { data: await this.orders.pay(auth, orderId, body) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/cancel')
  async cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: cancelSchema }) body: Cancel,
  ): Promise<{ data: OrderDetail }> {
    return { data: await this.orders.cancel(auth, orderId, body) };
  }

  /** Says no to a customer who asked to cancel (ADR 0041). Saying yes is cancelling the order. */
  @Roles('admin', 'manager', 'kitchen')
  @HttpCode(200)
  @Post('orders/:orderId/cancel-request/decline')
  async declineCancel(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.declineCancel(auth, orderId) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/undo')
  async undo(
    @CurrentAuth() auth: AuthContext,
    @Param('orderId', { schema: uuid }) orderId: string,
    @Body({ schema: undoSchema }) body: Undo,
  ): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.undo(auth, orderId, body) };
  }
}
