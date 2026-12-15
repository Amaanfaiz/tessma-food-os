import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Public, Roles, TenantId } from '../auth/decorators.js';
import { uuid } from '../organisation/organisation.schemas.js';
import { slug } from '../storefront/storefront.schemas.js';
import type { CollectionDay } from './collection-slots.js';
import { collectionSettingsSchema, type CollectionSettings } from './collection.schemas.js';
import { CollectionService } from './collection.service.js';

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
  @Roles('admin')
  @Put('locations/:locationId/collection-settings')
  async setSettings(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: collectionSettingsSchema }) body: CollectionSettings,
  ): Promise<{ data: CollectionSettings }> {
    return { data: await this.collection.setSettings(auth, locationId, body) };
  }

  @Public()
  @Get('storefront/:tenantSlug/locations/:locationSlug/collection-slots')
  async listSlots(
    @Param('tenantSlug', { schema: slug }) tenantSlug: string,
    @Param('locationSlug', { schema: slug }) locationSlug: string,
  ): Promise<{ data: { timeZone: string; days: CollectionDay[] } }> {
    return { data: await this.collection.listSlots(tenantSlug, locationSlug) };
  }
}
