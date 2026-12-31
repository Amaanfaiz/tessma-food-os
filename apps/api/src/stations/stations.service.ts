import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateStation, SetRoutes, StationDto, StationSetup, UpdateStation } from './stations.schemas.js';

const stationSelect = { id: true, name: true, isActive: true } as const;
const WRITE_ERRORS = { notFound: 'Station', conflict: 'This kitchen already has a station with that name.' };

/** The stations of a kitchen and which menu categories each one cooks (ADR 0006). */
@Injectable()
export class StationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getSetup(tenantId: string, locationId: string, db: Prisma.TransactionClient = this.prisma): Promise<StationSetup> {
    const location = await db.location.findFirst({ where: { tenantId, id: locationId }, select: { id: true } });
    if (!location) throw ApiError.notFound('Location');
    const stations = await db.station.findMany({ where: { tenantId, locationId }, select: stationSelect, orderBy: { name: 'asc' } });
    const categories = await db.category.findMany({
      where: { tenantId, brand: { locations: { some: { locationId, isActive: true } } } },
      select: {
        id: true,
        name: true,
        brand: { select: { name: true } },
        stations: { where: { locationId }, select: { stationId: true } },
      },
      orderBy: [{ brand: { name: 'asc' } }, { sortOrder: 'asc' }, { id: 'asc' }],
    });
    return {
      stations,
      categories: categories.map((c) => ({ id: c.id, name: c.name, brandName: c.brand.name, stationId: c.stations[0]?.stationId ?? null })),
    };
  }

  async create(auth: AuthContext, locationId: string, input: CreateStation): Promise<StationDto> {
    const { tenantId } = auth;
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const location = await tx.location.findFirst({ where: { tenantId, id: locationId }, select: { id: true } });
          if (!location) throw ApiError.notFound('Location');
          const station = await tx.station.create({ data: { tenantId, locationId, name: input.name }, select: stationSelect });
          await this.record(auth, 'station.created', 'station', station.id, { ...input, locationId }, tx);
          return station;
        }),
      WRITE_ERRORS,
    );
  }

  async update(auth: AuthContext, stationId: string, input: UpdateStation): Promise<StationDto> {
    const { tenantId } = auth;
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const station = await tx.station.update({
            // The address has no kitchen in it, so the guard can't check it.
            where: { tenantId_id: { tenantId, id: stationId }, ...(auth.locationIds && { locationId: { in: auth.locationIds } }) },
            data: input,
            select: stationSelect,
          });
          await this.record(auth, 'station.updated', 'station', stationId, input, tx);
          return station;
        }),
      WRITE_ERRORS,
    );
  }

  async setRoutes(auth: AuthContext, locationId: string, { routes }: SetRoutes): Promise<StationSetup> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const setup = await this.getSetup(tenantId, locationId, tx);
      const stations = new Set(setup.stations.map((s) => s.id));
      const categories = new Set(setup.categories.map((c) => c.id));
      if (routes.some((r) => !stations.has(r.stationId))) throw ApiError.notFound('Station');
      if (routes.some((r) => !categories.has(r.categoryId))) throw ApiError.notFound('Category');
      // Only the categories shown here: a brand that is paused at this kitchen keeps its routes.
      await tx.categoryStation.deleteMany({ where: { tenantId, locationId, categoryId: { in: [...categories] } } });
      await tx.categoryStation.createMany({ data: routes.map((r) => ({ ...r, tenantId, locationId })) });
      await this.record(auth, 'location.station_routes_set', 'location', locationId, { routes }, tx);
      return this.getSetup(tenantId, locationId, tx);
    });
  }

  private record(auth: AuthContext, action: string, entityType: string, entityId: string, changes: Prisma.InputJsonObject, tx: Prisma.TransactionClient) {
    return this.audit.record({ tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType, entityId, changes }, tx);
  }
}
