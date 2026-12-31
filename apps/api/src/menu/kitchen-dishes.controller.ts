import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import {
  askPriceSchema,
  decidePriceSchema,
  listDishesSchema,
  soldOutSchema,
  type AskPrice,
  type DecidePrice,
  type KitchenDish,
  type KitchenDishes,
  type ListDishes,
  type PriceRequest,
  type SoldOut,
} from './kitchen-dishes.schemas.js';
import { KitchenDishesService } from './kitchen-dishes.service.js';
import { uuid } from './menu.schemas.js';

/** A kitchen's own dishes, for admins and its managers. A brand manager: only their brand's, and never the prices (ADR 0045). Every change answers with the dish as it is now. */
@ApiTags('kitchen dishes')
@ApiBearerAuth()
@Roles('admin', 'manager')
@Controller('locations/:locationId/dishes')
export class KitchenDishesController {
  constructor(private readonly dishes: KitchenDishesService) {}

  @Roles('admin', 'manager', 'brand_manager')
  @Get()
  async list(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Query({ schema: listDishesSchema }) query: ListDishes,
  ): Promise<{ data: KitchenDishes }> {
    return { data: await this.dishes.list(auth, locationId, query) };
  }

  @Roles('admin', 'manager', 'brand_manager')
  @Put(':productId/sold-out')
  async soldOut(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('productId', { schema: uuid }) productId: string,
    @Body({ schema: soldOutSchema }) body: SoldOut,
  ): Promise<{ data: KitchenDish }> {
    return { data: await this.dishes.setSoldOut(auth, locationId, productId, body.soldOut) };
  }

  /** Asking again replaces the question that is still open. */
  @Put(':productId/price')
  async askPrice(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('productId', { schema: uuid }) productId: string,
    @Body({ schema: askPriceSchema }) body: AskPrice,
  ): Promise<{ data: KitchenDish }> {
    return { data: await this.dishes.askPrice(auth, locationId, productId, body.pricePence) };
  }

  @Delete(':productId/price')
  async withdrawPrice(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('productId', { schema: uuid }) productId: string,
  ): Promise<{ data: KitchenDish }> {
    return { data: await this.dishes.withdrawPrice(auth, locationId, productId) };
  }
}

/** Prices are the admin's to decide. */
@ApiTags('kitchen dishes')
@ApiBearerAuth()
@Roles('admin')
@Controller('price-requests')
export class PriceRequestsController {
  constructor(private readonly dishes: KitchenDishesService) {}

  @Get()
  async list(@TenantId() tenantId: string): Promise<{ data: PriceRequest[] }> {
    return { data: await this.dishes.requests(tenantId) };
  }

  @HttpCode(200)
  @Post(':requestId/decision')
  async decide(
    @CurrentAuth() auth: AuthContext,
    @Param('requestId', { schema: uuid }) requestId: string,
    @Body({ schema: decidePriceSchema }) body: DecidePrice,
  ): Promise<{ data: { startsOn: string | null } }> {
    return { data: await this.dishes.decide(auth, requestId, body.approve) };
  }
}
