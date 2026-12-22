import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types.js';
import { CurrentAuth, Roles, TenantId } from '../auth/decorators.js';
import {
  createBrandSchema,
  createLocationSchema,
  locationBrandsSchema,
  updateBrandSchema,
  updateLocationSchema,
  uuid,
  type CreateBrand,
  type CreateLocation,
  type UpdateBrand,
  type UpdateLocation,
} from './organisation.schemas.js';
import { OrganisationService, type BrandDto, type CompanyDto, type LocationDto } from './organisation.service.js';

/** Reading: any signed-in member of staff (kitchen staff: only their own locations). Changing: admins only. */
@ApiTags('organisation')
@ApiBearerAuth()
@Controller()
export class OrganisationController {
  constructor(private readonly organisation: OrganisationService) {}

  @Get('companies')
  async listCompanies(@TenantId() tenantId: string): Promise<{ data: CompanyDto[] }> {
    return { data: await this.organisation.listCompanies(tenantId) };
  }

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

  @Roles('admin')
  @Post('brands')
  async createBrand(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: createBrandSchema }) body: CreateBrand,
  ): Promise<{ data: BrandDto }> {
    return { data: await this.organisation.createBrand(auth, body) };
  }

  @Roles('admin')
  @Patch('brands/:brandId')
  async updateBrand(
    @CurrentAuth() auth: AuthContext,
    @Param('brandId', { schema: uuid }) brandId: string,
    @Body({ schema: updateBrandSchema }) body: UpdateBrand,
  ): Promise<{ data: BrandDto }> {
    return { data: await this.organisation.updateBrand(auth, brandId, body) };
  }

  @Get('locations')
  async listLocations(@CurrentAuth() auth: AuthContext): Promise<{ data: LocationDto[] }> {
    return { data: await this.organisation.listLocations(auth) };
  }

  @Get('locations/:locationId')
  async getLocation(
    @TenantId() tenantId: string,
    @Param('locationId', { schema: uuid }) locationId: string,
  ): Promise<{ data: LocationDto }> {
    return { data: await this.organisation.getLocation(tenantId, locationId) };
  }

  @Roles('admin')
  @Post('locations')
  async createLocation(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: createLocationSchema }) body: CreateLocation,
  ): Promise<{ data: LocationDto }> {
    return { data: await this.organisation.createLocation(auth, body) };
  }

  @Roles('admin')
  @Patch('locations/:locationId')
  async updateLocation(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: updateLocationSchema }) body: UpdateLocation,
  ): Promise<{ data: LocationDto }> {
    return { data: await this.organisation.updateLocation(auth, locationId, body) };
  }

  /** Sets exactly which brands trade at the location. */
  @Roles('admin')
  @Put('locations/:locationId/brands')
  async setLocationBrands(
    @CurrentAuth() auth: AuthContext,
    @Param('locationId', { schema: uuid }) locationId: string,
    @Body({ schema: locationBrandsSchema }) body: { brandIds: string[] },
  ): Promise<{ data: LocationDto }> {
    return { data: await this.organisation.setLocationBrands(auth, locationId, body.brandIds) };
  }
}
