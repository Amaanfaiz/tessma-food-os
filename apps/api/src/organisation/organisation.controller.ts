import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { TENANT_HEADER, TenantGuard } from '../tenancy/tenant.guard.js';
import { TenantId } from '../tenancy/tenant-id.decorator.js';
import { OrganisationService, type BrandDto, type LocationDto } from './organisation.service.js';

const uuid = z.uuid('Must be a UUID.');

@ApiTags('organisation')
@ApiHeader({ name: TENANT_HEADER, required: true, description: 'Tenant UUID (Phase 1 only; replaced by sign-in on Day 4)' })
@UseGuards(TenantGuard)
@Controller()
export class OrganisationController {
  constructor(private readonly organisation: OrganisationService) {}

  @Get('brands')
  async listBrands(@TenantId() tenantId: string): Promise<{ data: BrandDto[] }> {
    return { data: await this.organisation.listBrands(tenantId) };
  }

  @Get('brands/:brandId')
  async getBrand(
    @TenantId() tenantId: string,
    @Param('brandId', { schema: uuid }) brandId: string,
  ): Promise<{ data: BrandDto }> {
    return { data: await this.organisation.getBrand(tenantId, brandId) };
  }

  @Get('locations')
  async listLocations(@TenantId() tenantId: string): Promise<{ data: LocationDto[] }> {
    return { data: await this.organisation.listLocations(tenantId) };
  }
}
