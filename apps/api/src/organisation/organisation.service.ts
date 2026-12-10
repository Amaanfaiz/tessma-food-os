import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateBrand, CreateLocation, UpdateBrand, UpdateLocation } from './organisation.schemas.js';

export interface CompanyDto {
  id: string;
  name: string;
}

export interface BrandDto {
  id: string;
  companyId: string;
  slug: string;
  name: string;
  description: string;
  primaryColor: string;
  isActive: boolean;
}

export interface LocationDto {
  id: string;
  companyId: string;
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
  companyId: true,
  slug: true,
  name: true,
  description: true,
  primaryColor: true,
  isActive: true,
} as const;

const locationSelect = {
  id: true,
  companyId: true,
  slug: true,
  name: true,
  addressLine1: true,
  city: true,
  postcode: true,
  timeZone: true,
  isActive: true,
  brands: { where: { isActive: true }, select: { brandId: true }, orderBy: { brandId: 'asc' } },
} as const satisfies Prisma.LocationSelect;

type LocationRow = Prisma.LocationGetPayload<{ select: typeof locationSelect }>;
const toLocationDto = ({ brands, ...location }: LocationRow): LocationDto => ({
  ...location,
  brandIds: brands.map((b) => b.brandId),
});

/**
 * Companies, brands and locations. EVERY query filters by the signed-in user's tenant: that is the
 * tenant-isolation rule. A record from another tenant is reported as "not found", never
 * "forbidden", so ids from other businesses can't even be confirmed to exist. Every change is
 * written to the audit log in the same transaction.
 */
@Injectable()
export class OrganisationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listCompanies(tenantId: string): Promise<CompanyDto[]> {
    return this.prisma.company.findMany({ where: { tenantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  listBrands(tenantId: string): Promise<BrandDto[]> {
    return this.prisma.brand.findMany({ where: { tenantId }, select: brandSelect, orderBy: { name: 'asc' } });
  }

  async getBrand(tenantId: string, brandId: string): Promise<BrandDto> {
    const brand = await this.prisma.brand.findFirst({ where: { tenantId, id: brandId }, select: brandSelect });
    if (!brand) throw ApiError.notFound('Brand');
    return brand;
  }

  async createBrand(auth: AuthContext, input: CreateBrand): Promise<BrandDto> {
    const { tenantId } = auth;
    return this.write('brand', () =>
      this.prisma.$transaction(async (tx) => {
        await this.requireCompany(tx, tenantId, input.companyId);
        const brand = await tx.brand.create({ data: { ...input, tenantId }, select: brandSelect });
        await this.audit.record({ ...actor(auth), action: 'brand.created', entityType: 'brand', entityId: brand.id, changes: input }, tx);
        return brand;
      }),
    );
  }

  async updateBrand(auth: AuthContext, brandId: string, input: UpdateBrand): Promise<BrandDto> {
    const { tenantId } = auth;
    return this.write('brand', () =>
      this.prisma.$transaction(async (tx) => {
        const brand = await tx.brand.update({ where: { tenantId_id: { tenantId, id: brandId } }, data: input, select: brandSelect });
        await this.audit.record({ ...actor(auth), action: 'brand.updated', entityType: 'brand', entityId: brand.id, changes: input }, tx);
        return brand;
      }),
    );
  }

  async listLocations(tenantId: string): Promise<LocationDto[]> {
    const rows = await this.prisma.location.findMany({ where: { tenantId }, orderBy: { name: 'asc' }, select: locationSelect });
    return rows.map(toLocationDto);
  }

  async getLocation(tenantId: string, locationId: string): Promise<LocationDto> {
    const row = await this.prisma.location.findFirst({ where: { tenantId, id: locationId }, select: locationSelect });
    if (!row) throw ApiError.notFound('Location');
    return toLocationDto(row);
  }

  async createLocation(auth: AuthContext, input: CreateLocation): Promise<LocationDto> {
    const { tenantId } = auth;
    return this.write('location', () =>
      this.prisma.$transaction(async (tx) => {
        await this.requireCompany(tx, tenantId, input.companyId);
        const row = await tx.location.create({ data: { ...input, tenantId }, select: locationSelect });
        await this.audit.record({ ...actor(auth), action: 'location.created', entityType: 'location', entityId: row.id, changes: input }, tx);
        return toLocationDto(row);
      }),
    );
  }

  async updateLocation(auth: AuthContext, locationId: string, input: UpdateLocation): Promise<LocationDto> {
    const { tenantId } = auth;
    return this.write('location', () =>
      this.prisma.$transaction(async (tx) => {
        const row = await tx.location.update({
          where: { tenantId_id: { tenantId, id: locationId } },
          data: input,
          select: locationSelect,
        });
        await this.audit.record({ ...actor(auth), action: 'location.updated', entityType: 'location', entityId: row.id, changes: input }, tx);
        return toLocationDto(row);
      }),
    );
  }

  /** Sets exactly which brands trade at a location. Links are deactivated, never deleted (history). */
  async setLocationBrands(auth: AuthContext, locationId: string, brandIds: string[]): Promise<LocationDto> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const location = await tx.location.findFirst({ where: { tenantId, id: locationId }, select: { id: true } });
      if (!location) throw ApiError.notFound('Location');
      const found = await tx.brand.count({ where: { tenantId, id: { in: brandIds } } });
      if (found !== brandIds.length) throw ApiError.notFound('Brand');

      await tx.brandLocation.updateMany({
        where: { tenantId, locationId, brandId: { notIn: brandIds } },
        data: { isActive: false },
      });
      for (const brandId of brandIds) {
        await tx.brandLocation.upsert({
          where: { brandId_locationId: { brandId, locationId } },
          update: { isActive: true },
          create: { tenantId, brandId, locationId },
        });
      }
      await this.audit.record(
        { ...actor(auth), action: 'location.brands_set', entityType: 'location', entityId: locationId, changes: { brandIds } },
        tx,
      );
      const row = await tx.location.findFirstOrThrow({ where: { tenantId, id: locationId }, select: locationSelect });
      return toLocationDto(row);
    });
  }

  private async requireCompany(tx: Prisma.TransactionClient, tenantId: string, companyId: string): Promise<void> {
    const company = await tx.company.findFirst({ where: { tenantId, id: companyId }, select: { id: true } });
    if (!company) throw ApiError.notFound('Company');
  }

  /** Turns database rule violations into API errors: duplicate slug → 409, missing row → 404. */
  private async write<T>(what: 'brand' | 'location', run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      const code = prismaErrorCode(error);
      if (code === 'P2002') throw ApiError.conflict(`A ${what} with this slug already exists.`);
      if (code === 'P2025') throw ApiError.notFound(what === 'brand' ? 'Brand' : 'Location');
      throw error;
    }
  }
}

const actor = (auth: AuthContext) => ({ tenantId: auth.tenantId, actorUserId: auth.userId });
