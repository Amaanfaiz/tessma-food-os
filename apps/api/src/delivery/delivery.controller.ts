import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import {
  deliveryAreaSchema,
  deliveryCheckSchema,
  deliveryPauseSchema,
  type DeliveryAnswer,
  type DeliveryAreaInput,
  type DeliveryCheck,
  type DeliveryPause,
  type DeliverySettings,
} from './delivery.schemas.js';
import { DeliveryService } from './delivery.service.js';

/** Every change answers with the kitchen's whole delivery settings. */
@ApiTags('delivery')
@Controller()
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @ApiBearerAuth()
  @Get('locations/:locationId/delivery')
  async settings(@TenantId() tenantId: string, @Param('locationId', { schema: uuid }) locationId: string): Promise<{ data: DeliverySettings }> {
    return { data: await this.delivery.settings(tenantId, locationId) };
  }

  @ApiBearerAuth()
  @Roles('admin', 'manager')
  @Put('locations/:locationId/delivery')
  async pause(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: deliveryPauseSchema }) body: DeliveryPause,
  ): Promise<{ data: DeliverySettings }> {
    return { data: await this.delivery.pause(auth, locationId, body.paused) };
  }

  @ApiBearerAuth()
  /** Areas have fees and minimum orders, and prices are the admin's (ADR 0043). */
  @Roles('admin')
  @Post('locations/:locationId/delivery-areas')
  async add(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: deliveryAreaSchema }) body: DeliveryAreaInput,
  ): Promise<{ data: DeliverySettings }> {
    return { data: await this.delivery.addArea(auth, locationId, body) };
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Put('delivery-areas/:areaId')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Param('areaId', { schema: uuid }) areaId: string,
    @Body({ schema: deliveryAreaSchema }) body: DeliveryAreaInput,
  ): Promise<{ data: DeliverySettings }> {
    return { data: await this.delivery.updateArea(auth, areaId, body) };
  }

  @ApiBearerAuth()
  @Roles('admin')
  @Delete('delivery-areas/:areaId')
  async remove(@CurrentAuth() auth: AuthContext, @Param('areaId', { schema: uuid }) areaId: string): Promise<{ data: DeliverySettings }> {
    return { data: await this.delivery.removeArea(auth, areaId) };
  }

  /** POST, so that a customer's postcode never ends up in an address or a server log. Nothing is stored. */
  @Public()
  @HttpCode(200)
  @Post('storefront/:tenantSlug/locations/:locationSlug/delivery-check')
  async check(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
    @Body({ schema: deliveryCheckSchema }) body: DeliveryCheck,
  ): Promise<{ data: DeliveryAnswer }> {
    return { data: await this.delivery.check(tenantSlug, locationSlug, body.postcode) };
  }
}
