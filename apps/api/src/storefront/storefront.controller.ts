import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../auth/decorators.js';
import { StorefrontService, type StorefrontInfo, type StorefrontMenu } from './storefront.service.js';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Not a valid address.').max(60);

/** Customer-facing, read-only and public: no sign-in, no personal data, nothing internal. */
@ApiTags('storefront')
@Public()
@Controller('storefront/:tenantSlug')
export class StorefrontController {
  constructor(private readonly storefront: StorefrontService) {}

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
}
