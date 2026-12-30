import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { collectionDays, isOfferedSlot, localTime, withoutFullSlots, type CollectionDay, type CollectionRules } from './collection-slots.js';
import { toMinute, toTime, type CollectionSettings, type OnlineOrders, type SpecialDay, type SpecialDayInput } from './collection.schemas.js';
import { ordersOffNow, ordersOffSelect, type OrdersOff } from './orders-off.js';

/** How long an unfinished payment keeps its place. After that it no longer counts, so abandoned checkouts can't fill a kitchen. */
export const PENDING_HOLD_MINUTES = 15;

const DAY = 24 * 60 * 60_000;
/** How far ahead a special day can be set: catches a mistyped year. */
const MAX_DAYS_AHEAD = 731;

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

/** The rules plus the special days that still matter (from yesterday, so no time zone is cut off). */
const rulesWithDays = (now: Date) =>
  ({
    ...rulesSelect,
    specialDays: {
      where: { date: { gte: new Date(now.getTime() - 2 * DAY) } },
      select: { date: true, opensMinute: true, closesMinute: true },
      orderBy: { date: 'asc' },
    },
  }) as const satisfies Prisma.LocationSelect;
type RulesWithDaysRow = Prisma.LocationGetPayload<{ select: ReturnType<typeof rulesWithDays> }>;

const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
const toRules = (row: RulesWithDaysRow): CollectionRules => ({
  timeZone: row.timeZone,
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  maxOrders: row.collectionMaxOrders,
  hours: row.openingHours,
  specialDays: row.specialDays.map(({ date, opensMinute, closesMinute }) => ({
    date: date.toISOString().slice(0, 10),
    period: opensMinute === null || closesMinute === null ? null : { opensMinute, closesMinute },
  })),
});
const toSettings = (row: RulesRow): CollectionSettings => ({
  leadMinutes: row.collectionLeadMinutes,
  slotMinutes: row.collectionSlotMinutes,
  daysAhead: row.collectionDaysAhead,
  maxOrders: row.collectionMaxOrders,
  hours: row.openingHours.map((h) => ({ weekday: h.weekday, opens: toTime(h.opensMinute), closes: toTime(h.closesMinute) })),
});

const slotEnd = (start: Date, rules: CollectionRules) => new Date(start.getTime() + rules.slotMinutes * 60_000);

const badDate = (message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path: 'date', message }]);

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

  async getOnlineOrders(tenantId: string, locationId: string, db: Prisma.TransactionClient = this.prisma): Promise<{ ordersOff: OrdersOff | null }> {
    const row = await db.location.findFirst({ where: { tenantId, id: locationId }, select: ordersOffSelect });
    if (!row) throw ApiError.notFound('Location');
    return { ordersOff: ordersOffNow(row, this.clock.now()) };
  }

  /** Stops or starts new online orders. Orders that are already placed carry on, and so do the till and the tables. */
  async setOnlineOrders({ tenantId, userId: actorUserId }: AuthContext, locationId: string, input: OnlineOrders): Promise<{ ordersOff: OrdersOff | null }> {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenantId, locationId); // an order being placed right now finishes first
      const before = await this.getOnlineOrders(tenantId, locationId, tx);
      const until = input.on || input.minutes === null ? null : new Date(this.clock.now().getTime() + input.minutes * 60_000);
      const after = { ordersOff: input.on ? null : { until: until?.toISOString() ?? null } };
      await tx.location.updateMany({ where: { tenantId, id: locationId }, data: { ordersOff: !input.on, ordersOffUntil: until } });
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        await this.audit.record(
          { tenantId, actorUserId, action: input.on ? 'location.orders_on' : 'location.orders_off', entityType: 'location', entityId: locationId, ...(after.ordersOff && { changes: { until: after.ordersOff.until } }) },
          tx,
        );
      }
      return after;
    });
  }

  /** Special days from today on (the kitchen's own date), soonest first. */
  async listSpecialDays(tenantId: string, locationId: string, db: Prisma.TransactionClient = this.prisma): Promise<SpecialDay[]> {
    const now = this.clock.now();
    const row = await db.location.findFirst({ where: { tenantId, id: locationId }, select: rulesWithDays(now) });
    if (!row) throw ApiError.notFound('Location');
    const { timeZone, specialDays } = toRules(row);
    const today = localTime(now, timeZone).date;
    const days = specialDays.filter((d) => d.date >= today);
    if (days.length === 0) return [];

    const orders = await db.order.groupBy({
      by: ['collectionAt'],
      where: {
        tenantId,
        locationId,
        status: { in: ['placed', 'accepted', 'preparing', 'ready'] },
        collectionAt: { gte: new Date(toDate(days[0].date).getTime() - DAY) },
      },
      _count: true,
    });
    const taken = orders.map((o) => ({ ...localTime(o.collectionAt, timeZone), count: o._count }));
    return days.map(({ date, period }) => ({
      date,
      hours: period && { opens: toTime(period.opensMinute), closes: toTime(period.closesMinute) },
      affectedOrders: taken
        .filter((o) => o.date === date && !(period && o.minute >= period.opensMinute && o.minute < period.closesMinute))
        .reduce((n, o) => n + o.count, 0),
    }));
  }

  async setSpecialDay(auth: AuthContext, locationId: string, date: string, { hours }: SpecialDayInput): Promise<SpecialDay[]> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenantId, locationId); // an order being placed right now finishes first, so it is counted
      const location = await tx.location.findFirst({ where: { tenantId, id: locationId }, select: { timeZone: true } });
      if (!location) throw ApiError.notFound('Location');
      const today = localTime(this.clock.now(), location.timeZone).date;
      if (date < today) throw badDate('Choose today or a later date.');
      if (toDate(date).getTime() - toDate(today).getTime() > MAX_DAYS_AHEAD * DAY) throw badDate('Choose a date in the next two years.');

      const minutes = { opensMinute: hours && toMinute(hours.opens), closesMinute: hours && toMinute(hours.closes) };
      const key = { tenantId, locationId, date: toDate(date) };
      await tx.specialDay.upsert({ where: { tenantId_locationId_date: key }, create: { ...key, ...minutes }, update: minutes });
      await this.recordDay(tx, auth, 'location.special_day_set', locationId, { date, hours });
      return this.listSpecialDays(tenantId, locationId, tx);
    });
  }

  async removeSpecialDay(auth: AuthContext, locationId: string, date: string): Promise<SpecialDay[]> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.specialDay.deleteMany({ where: { tenantId, locationId, date: toDate(date) } });
      if (count === 0) throw ApiError.notFound('Special day');
      await this.recordDay(tx, auth, 'location.special_day_removed', locationId, { date });
      return this.listSpecialDays(tenantId, locationId, tx);
    });
  }

  private recordDay(tx: Prisma.TransactionClient, auth: AuthContext, action: string, locationId: string, changes: Prisma.InputJsonObject) {
    return this.audit.record(
      { tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType: 'location', entityId: locationId, changes },
      tx,
    );
  }

  /** What customers can pick right now, without full times. Empty when the kitchen isn't taking orders. */
  async listSlots(tenantSlug: string, locationSlug: string): Promise<{ timeZone: string; ordersOff: OrdersOff | null; days: CollectionDay[] }> {
    const row = await this.prisma.location.findFirst({
      where: { slug: locationSlug, isActive: true, tenant: { slug: tenantSlug } },
      select: { ...rulesWithDays(this.clock.now()), ...ordersOffSelect },
    });
    if (!row) throw ApiError.notFound('Kitchen');
    const ordersOff = ordersOffNow(row, this.clock.now());
    if (ordersOff) return { timeZone: row.timeZone, ordersOff, days: [] };
    const rules = toRules(row);
    const days = collectionDays(rules, this.clock.now());
    const first = days.at(0)?.slots.at(0);
    const last = days.at(-1)?.slots.at(-1);
    if (rules.maxOrders === null || !first || !last) return { timeZone: row.timeZone, ordersOff, days };
    const taken = await this.prisma.order.groupBy({
      by: ['collectionAt'],
      where: this.takesPlace(row.tenantId, row.id, new Date(first), slotEnd(new Date(last), rules)),
      _count: true,
    });
    return {
      timeZone: row.timeZone,
      ordersOff,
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
    const rules = toRules(await tx.location.findFirstOrThrow({ where: { tenantId, id: locationId }, select: rulesWithDays(this.clock.now()) }));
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
