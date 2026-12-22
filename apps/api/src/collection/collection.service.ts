import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { collectionDays, isOfferedSlot, withoutFullSlots, type CollectionDay, type CollectionRules } from './collection-slots.js';
import { toMinute, toTime, type CollectionSettings } from './collection.schemas.js';

/** How long an unfinished payment keeps its place. After that it no longer counts, so abandoned checkouts can't fill a kitchen. */
export const PENDING_HOLD_MINUTES = 15;

const rulesSelect = {
  id: true,
  tenantId: true,
  timeZone: true,
  collectionLeadMinutes: true,
  collectionSlotMinutes: true,
  collectionDaysAhead: true,
  collectionMaxOrders: true,
  openingHours: { select: { weekday: true, opensMinute: true, closesMinute: true }, orderBy: { weekday: 'asc' } },
} as const satisfies Prisma.LocationSelect;
type RulesRow = Prisma.LocationGetPayload<{ select: typeof rulesSelect }>;

const toRules = (row: RulesRow): CollectionRules => ({
  timeZone: row.timeZone,
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  maxOrders: row.collectionMaxOrders,
  hours: row.openingHours,
});
const toSettings = (row: RulesRow): CollectionSettings => ({
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  maxOrders: row.collectionMaxOrders,
  hours: row.openingHours.map((h) => ({ weekday: h.weekday, opens: toTime(h.opensMinute), closes: toTime(h.closesMinute) })),
});

const slotEnd = (start: Date, rules: CollectionRules) => new Date(start.getTime() + rules.slotMinutes * 60_000);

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
          collectionMaxOrders: input.maxOrders,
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

  /** What customers can pick right now, without full times. Empty when the kitchen isn't taking orders. */
  async listSlots(tenantSlug: string, locationSlug: string): Promise<{ timeZone: string; days: CollectionDay[] }> {
    const row = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: rulesSelect,
    });
    if (!row) throw ApiError.notFound('Kitchen');
    const rules = toRules(row);
    const days = collectionDays(rules, this.clock.now());
    const first = days.at(0)?.slots.at(0);
    const last = days.at(-1)?.slots.at(-1);
    if (rules.maxOrders === null || !first || !last) return { timeZone: row.timeZone, days };
    const taken = await this.prisma.order.groupBy({
      by: ['collectionAt'],
      where: this.takesPlace(row.tenantId, row.id, new Date(first), slotEnd(new Date(last), rules)),
      _count: true,
    });
    return {
      timeZone: row.timeZone,
      days: withoutFullSlots(days, rules, taken.map((t) => ({ collectionAt: t.collectionAt, orders: t._count }))),
    };
  }

  /**
   * Holds the kitchen's row until the transaction ends, so two customers can't both take the last
   * place at a time. Call it before `isFree`, in the transaction that stores the order.
   */
  async lock(tx: Prisma.TransactionClient, tenantId: string, locationId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM locations WHERE tenant_id = ${tenantId}::uuid AND id = ${locationId}::uuid FOR NO KEY UPDATE`;
  }

  /** Can this time still be chosen: is it offered, and not full? */
  async isFree(tx: Prisma.TransactionClient, tenantId: string, locationId: string, collectionAt: Date): Promise<boolean> {
    const rules = toRules(await tx.location.findFirstOrThrow({ where: { tenantId, id: locationId }, select: rulesSelect }));
    if (!isOfferedSlot(rules, this.clock.now(), collectionAt)) return false;
    if (rules.maxOrders === null) return true;
    const taken = await tx.order.count({ where: this.takesPlace(tenantId, locationId, collectionAt, slotEnd(collectionAt, rules)) });
    return taken < rules.maxOrders;
  }

  /** Orders that use up a place between two times: all but cancelled ones and abandoned payments. */
  private takesPlace(tenantId: string, locationId: string, from: Date, until: Date): Prisma.OrderWhereInput {
    const heldSince = new Date(this.clock.now().getTime() - PENDING_HOLD_MINUTES * 60_000);
    return {
      tenantId,
      locationId,
      collectionAt: { gte: from, lt: until },
      OR: [{ status: { notIn: ['cancelled', 'pending_payment'] } }, { status: 'pending_payment', createdAt: { gte: heldSince } }],
    };
  }
}
