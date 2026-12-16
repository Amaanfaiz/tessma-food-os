import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import {
  listOrdersSchema,
  prepSchema,
  undoSchema,
  type KitchenBoard,
  type KitchenOrder,
  type ListOrders,
  type OrderDetail,
  type OrderSummary,
  type PrepChange,
  type Undo,
} from './orders.schemas.js';
import { OrdersService } from './orders.service.js';

/**
 * Any signed-in role may move an order along: that is the kitchen's job, so these writes are the
 * exception to "writes are admin only" (ADR 0006). Repeating a step that is done answers 200.
 */
@ApiTags('orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  async list(
    @TenantId() tenantId: string,
    @Query({ schema: listOrdersSchema }) query: ListOrders,
  ): Promise<{ data: { orders: OrderSummary[]; nextCursor: string | null } }> {
    return { data: await this.orders.list(tenantId, query) };
  }

  @Get('orders/:orderId')
  async detail(@TenantId() tenantId: string, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: OrderDetail }> {
    return { data: await this.orders.detail(tenantId, orderId) };
  }

  @Get('locations/:locationId/kitchen-board')
  async board(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: KitchenBoard }> {
    return { data: await this.orders.board(tenantId, locationId) };
  }

  @HttpCode(200)
  @Post('orders/:orderId/accept')
  async accept(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.accept(auth, orderId) };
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

  @HttpCode(200)
  @Post('orders/:orderId/complete')
  async complete(@CurrentAuth() auth: AuthContext, @Param('orderId', { schema: uuid }) orderId: string): Promise<{ data: KitchenOrder }> {
    return { data: await this.orders.complete(auth, orderId) };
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
