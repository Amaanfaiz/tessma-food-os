import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import {
  calendarDate,
  collectionSettingsSchema,
  extraTimeSchema,
  onlineOrdersSchema,
  specialDaySchema,
  type CollectionSettings,
  type ExtraTime,
  type OnlineOrders,
  type SpecialDay,
  type SpecialDayInput,
} from './collection.schemas.js';
import { CollectionService, type CollectionSlots } from './collection.service.js';
import type { OrdersOff } from './orders-off.js';
import type { KitchenWait } from './waiting.js';

@ApiTags('collection')
@Controller()
export class CollectionController {
  constructor(private readonly collection: CollectionService) {}

  @ApiBearerAuth()
  @Get('locations/:locationId/collection-settings')
  async getSettings(
    @TenantId() tenantId: string,
    @Param('locationId', { schema: uuid }) locationId: string,
  ): Promise<{ data: CollectionSettings }> {
    return { data: await this.collection.getSettings(tenantId, locationId) };
  }

  /** Replaces the opening hours and slot rules together. */
  @ApiBearerAuth()
  @Roles('admin', 'manager')
  @Put('locations/:locationId/collection-settings')
  async setSettings(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: collectionSettingsSchema }) body: CollectionSettings,
  ): Promise<{ data: CollectionSettings }> {
    return { data: await this.collection.setSettings(auth, locationId, body) };
  }

  @ApiBearerAuth()
  @Roles('admin', 'manager', 'kitchen')
  @Get('locations/:locationId/online-orders')
  async getOnlineOrders(
    @TenantId() tenantId: string,
    @Param('locationId', { schema: uuid }) locationId: string,
  ): Promise<{ data: { ordersOff: OrdersOff | null } }> {
    return { data: await this.collection.getOnlineOrders(tenantId, locationId) };
  }

  /** The kitchen's own staff may switch it too: they see how busy it is (ADR 0035). */
  @ApiBearerAuth()
  @Roles('admin', 'manager', 'kitchen')
  @Put('locations/:locationId/online-orders')
  async setOnlineOrders(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: onlineOrdersSchema }) body: OnlineOrders,
  ): Promise<{ data: { ordersOff: OrdersOff | null } }> {
    return { data: await this.collection.setOnlineOrders(auth, locationId, body) };
  }

  /** New orders take longer for the next hour. For the kitchen's own staff too (ADR 0036). */
  @ApiBearerAuth()
  @Roles('admin', 'manager', 'kitchen')
  @Put('locations/:locationId/extra-time')
  async setExtraTime(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: extraTimeSchema }) body: ExtraTime,
  ): Promise<{ data: { wait: KitchenWait } }> {
    return { data: await this.collection.setExtraTime(auth, locationId, body) };
  }

  /** Today and later, soonest first. */
  @ApiBearerAuth()
  @Get('locations/:locationId/special-days')
  async listSpecialDays(
    @TenantId() tenantId: string,
    @Param('locationId', { schema: uuid }) locationId: string,
  ): Promise<{ data: SpecialDay[] }> {
    return { data: await this.collection.listSpecialDays(tenantId, locationId) };
  }

  /** Closes the kitchen or changes its hours on one date, replacing what was set for it. */
  @ApiBearerAuth()
  @Roles('admin', 'manager')
  @Put('locations/:locationId/special-days/:date')
  async setSpecialDay(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('date', { schema: calendarDate }) date: string,
    @Body({ schema: specialDaySchema }) body: SpecialDayInput,
  ): Promise<{ data: SpecialDay[] }> {
    return { data: await this.collection.setSpecialDay(auth, locationId, date, body) };
  }

  /** Back to the weekday's normal hours. */
  @ApiBearerAuth()
  @Roles('admin', 'manager')
  @Delete('locations/:locationId/special-days/:date')
  async removeSpecialDay(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Param('date', { schema: calendarDate }) date: string,
  ): Promise<{ data: SpecialDay[] }> {
    return { data: await this.collection.removeSpecialDay(auth, locationId, date) };
  }

  @Public()
  @Get('storefront/:tenantSlug/locations/:locationSlug/collection-slots')
  async listSlots(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
  ): Promise<{ data: CollectionSlots }> {
    return { data: await this.collection.listSlots(tenantSlug, locationSlug) };
  }
}
