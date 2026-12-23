import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { codesFor } from './delivery-postcode.js';
import type { DeliveryAnswer, DeliveryAreaInput, DeliverySettings } from './delivery.schemas.js';

const MAX_AREAS = 20;
const terms = { feePence: true, minOrderPence: true, minMinutes: true, maxMinutes: true } as const satisfies Prisma.DeliveryAreaSelect;

const badField = (path: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path, message }]);

/** Where a kitchen delivers, and for how much (ADR 0018). */
@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async settings(tenantId: string, locationId: string, db: Prisma.TransactionClient = this.prisma): Promise<DeliverySettings> {
    const location = await db.location.findFirst({
      where: { tenantId, id: locationId },
      select: {
        deliveryPaused: true,
        deliveryAreas: {
          orderBy: [{ feePence: 'asc' }, { name: 'asc' }, { id: 'asc' }],
          select: { id: true, name: true, ...terms, postcodes: { select: { code: true }, orderBy: { code: 'asc' } } },
        },
      },
    });
    if (!location) throw ApiError.notFound('Location');
    return {
      paused: location.deliveryPaused,
      areas: location.deliveryAreas.map(({ postcodes, ...area }) => ({ ...area, postcodes: postcodes.map((p) => p.code) })),
    };
  }

  pause(auth: AuthContext, locationId: string, paused: boolean): Promise<DeliverySettings> {
    return this.change(auth, locationId, async (tx) => {
      const { count } = await tx.location.updateMany({
        where: { tenantId: auth.tenantId, id: locationId, deliveryPaused: !paused },
        data: { deliveryPaused: paused },
      });
      return count === 0 ? null : { action: paused ? 'location.delivery_paused' : 'location.delivery_resumed' };
    });
  }

  addArea(auth: AuthContext, locationId: string, input: DeliveryAreaInput): Promise<DeliverySettings> {
    return this.change(auth, locationId, async (tx) => {
      const { tenantId } = auth;
      if ((await tx.deliveryArea.count({ where: { tenantId, locationId } })) >= MAX_AREAS) throw ApiError.conflict(`A kitchen can have up to ${MAX_AREAS} areas.`);
      const { postcodes, ...area } = input;
      const { id } = await tx.deliveryArea.create({ data: { tenantId, locationId, ...area }, select: { id: true } });
      await this.setPostcodes(tx, { tenantId, locationId, areaId: id }, postcodes);
      return { action: 'location.delivery_area_added', changes: input };
    });
  }

  async updateArea(auth: AuthContext, areaId: string, input: DeliveryAreaInput): Promise<DeliverySettings> {
    const { tenantId } = auth;
    const locationId = await this.locationOf(tenantId, areaId);
    return this.change(auth, locationId, async (tx) => {
      const { postcodes, ...area } = input;
      const { count } = await tx.deliveryArea.updateMany({ where: { tenantId, locationId, id: areaId }, data: area });
      if (count === 0) throw ApiError.notFound('Delivery area');
      await this.setPostcodes(tx, { tenantId, locationId, areaId }, postcodes);
      return { action: 'location.delivery_area_changed', changes: input };
    });
  }

  async removeArea(auth: AuthContext, areaId: string): Promise<DeliverySettings> {
    const { tenantId } = auth;
    const locationId = await this.locationOf(tenantId, areaId);
    return this.change(auth, locationId, async (tx) => {
      const area = await tx.deliveryArea.findFirst({ where: { tenantId, id: areaId }, select: { name: true } });
      if (!area) throw ApiError.notFound('Delivery area');
      await tx.deliveryArea.delete({ where: { tenantId_id: { tenantId, id: areaId } } });
      return { action: 'location.delivery_area_removed', changes: area };
    });
  }

  async check(tenantSlug: string, locationSlug: string, postcode: string): Promise<DeliveryAnswer> {
    const location = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: { id: true, tenantId: true },
    });
    if (!location) throw ApiError.notFound('Kitchen');
    return this.answer(location.tenantId, location.id, postcode);
  }

  /** Does this kitchen deliver to a (tidy) postcode? The most exact match decides: "WA14 1" before "WA14". */
  async answer(tenantId: string, locationId: string, postcode: string, db: Prisma.TransactionClient = this.prisma): Promise<DeliveryAnswer> {
    const location = await db.location.findFirstOrThrow({
      where: { tenantId, id: locationId },
      select: { deliveryPaused: true, _count: { select: { deliveryAreas: true } } },
    });
    if (location._count.deliveryAreas === 0) return { postcode, delivers: false, reason: 'no_delivery' };
    const [sector, district] = codesFor(postcode);
    const found = await db.deliveryPostcode.findMany({
      where: { tenantId, locationId, code: { in: [sector, district] } },
      select: { code: true, area: { select: terms } },
    });
    const match = found.find((f) => f.code === sector) ?? found[0];
    if (!match) return { postcode, delivers: false, reason: 'outside' };
    if (location.deliveryPaused) return { postcode, delivers: false, reason: 'paused' };
    return { postcode, delivers: true, ...match.area };
  }

  private async locationOf(tenantId: string, areaId: string): Promise<string> {
    const area = await this.prisma.deliveryArea.findFirst({ where: { tenantId, id: areaId }, select: { locationId: true } });
    if (!area) throw ApiError.notFound('Delivery area');
    return area.locationId;
  }

  private async setPostcodes(tx: Prisma.TransactionClient, key: { tenantId: string; locationId: string; areaId: string }, codes: string[]): Promise<void> {
    const { tenantId, locationId, areaId } = key;
    const taken = await tx.deliveryPostcode.findFirst({
      where: { tenantId, locationId, code: { in: codes }, areaId: { not: areaId } },
      select: { code: true, area: { select: { name: true } } },
    });
    if (taken) throw badField('postcodes', `${taken.code} is already in “${taken.area.name}”.`);
    await tx.deliveryPostcode.deleteMany({ where: key });
    await tx.deliveryPostcode.createMany({ data: codes.map((code) => ({ ...key, code })) });
  }

  /** One change at a time per kitchen, so two admins can't put a postcode in two areas. */
  private change(
    auth: AuthContext,
    locationId: string,
    work: (tx: Prisma.TransactionClient) => Promise<{ action: string; changes?: Prisma.InputJsonObject } | null>,
  ): Promise<DeliverySettings> {
    const { tenantId, userId: actorUserId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<unknown[]>`SELECT 1 FROM locations WHERE tenant_id = ${tenantId}::uuid AND id = ${locationId}::uuid FOR NO KEY UPDATE`;
      if (rows.length === 0) throw ApiError.notFound('Location');
      const event = await work(tx);
      if (event) await this.audit.record({ tenantId, actorUserId, ...event, entityType: 'location', entityId: locationId }, tx);
      return this.settings(tenantId, locationId, tx);
    });
  }
}
