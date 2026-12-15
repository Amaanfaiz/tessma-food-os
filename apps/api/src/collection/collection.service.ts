import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { collectionDays, type CollectionDay, type CollectionRules } from './collection-slots.js';
import { toMinute, toTime, type CollectionSettings } from './collection.schemas.js';

const rulesSelect = {
  timeZone: true,
  collectionLeadMinutes: true,
  collectionSlotMinutes: true,
  collectionDaysAhead: true,
  openingHours: { select: { weekday: true, opensMinute: true, closesMinute: true }, orderBy: { weekday: 'asc' } },
} as const satisfies Prisma.LocationSelect;
type RulesRow = Prisma.LocationGetPayload<{ select: typeof rulesSelect }>;

const toRules = (row: RulesRow): CollectionRules => ({
  timeZone: row.timeZone,
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  hours: row.openingHours,
});
const toSettings = (row: RulesRow): CollectionSettings => ({
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  hours: row.openingHours.map((h) => ({ weekday: h.weekday, opens: toTime(h.opensMinute), closes: toTime(h.closesMinute) })),
});

/** Opening hours and collection slots of a kitchen (ADR 0005). */
@Injectable()
export class CollectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async getSettings(tenantId: string, locationId: string): Promise<CollectionSettings> {
    const row = await this.prisma.location.findFirst({ where: { tenantId, id: locationId }, select: rulesSelect });
    if (!row) throw ApiError.notFound('Location');
    return toSettings(row);
  }

  async setSettings(auth: AuthContext, locationId: string, input: CollectionSettings): Promise<CollectionSettings> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      // Updating the location first also makes two admins saving at once wait for each other.
      const { count } = await tx.location.updateMany({
        where: { tenantId, id: locationId },
        data: {
          collectionLeadMinutes: input.leadMinutes,
          collectionSlotMinutes: input.slotMinutes,
          collectionDaysAhead: input.daysAhead,
        },
      });
      if (count === 0) throw ApiError.notFound('Location');
      await tx.openingHours.deleteMany({ where: { tenantId, locationId } });
      await tx.openingHours.createMany({
        data: input.hours.map((h) => ({
          tenantId,
          locationId,
          weekday: h.weekday,
          opensMinute: toMinute(h.opens),
          closesMinute: toMinute(h.closes),
        })),
      });
      await this.audit.record(
        { tenantId, actorUserId: auth.userId, action: 'location.collection_set', entityType: 'location', entityId: locationId, changes: input },
        tx,
      );
      return toSettings(await tx.location.findFirstOrThrow({ where: { tenantId, id: locationId }, select: rulesSelect }));
    });
  }

  /** What customers can pick right now. Empty when the kitchen isn't taking orders. */
  async listSlots(tenantSlug: string, locationSlug: string): Promise<{ timeZone: string; days: CollectionDay[] }> {
    const row = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: rulesSelect,
    });
    if (!row) throw ApiError.notFound('Kitchen');
    return { timeZone: row.timeZone, days: collectionDays(toRules(row), this.clock.now()) };
  }

  async rulesFor(tx: Prisma.TransactionClient, tenantId: string, locationId: string): Promise<CollectionRules> {
    return toRules(await tx.location.findFirstOrThrow({ where: { tenantId, id: locationId }, select: rulesSelect }));
  }
}
