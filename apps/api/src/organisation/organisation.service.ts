import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BrandDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  primaryColor: string;
  isActive: boolean;
}

export interface LocationDto {
  id: string;
  slug: string;
  name: string;
  addressLine1: string;
  city: string;
  postcode: string;
  timeZone: string;
  isActive: boolean;
  brandIds: string[];
}

const brandSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  primaryColor: true,
  isActive: true,
} as const;

/**
 * Brands and locations. EVERY query filters by tenantId: that is the tenant-isolation rule.
 * A record from another tenant is reported as "not found", never "forbidden", so ids from other
 * businesses can't even be confirmed to exist.
 */
@Injectable()
export class OrganisationService {
  constructor(private readonly prisma: PrismaService) {}

  listBrands(tenantId: string): Promise<BrandDto[]> {
    return this.prisma.brand.findMany({ where: { tenantId }, select: brandSelect, orderBy: { name: 'asc' } });
  }

  async getBrand(tenantId: string, brandId: string): Promise<BrandDto> {
    const brand = await this.prisma.brand.findFirst({ where: { tenantId, id: brandId }, select: brandSelect });
    if (!brand) throw ApiError.notFound('Brand');
    return brand;
  }

  async listLocations(tenantId: string): Promise<LocationDto[]> {
    const rows = await this.prisma.location.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        slug: true,
        name: true,
        addressLine1: true,
        city: true,
        postcode: true,
        timeZone: true,
        isActive: true,
        brands: { where: { isActive: true }, select: { brandId: true }, orderBy: { brandId: 'asc' } },
      },
    });
    return rows.map(({ brands, ...location }) => ({ ...location, brandIds: brands.map((b) => b.brandId) }));
  }
}
