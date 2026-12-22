import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { localTime } from '../collection/collection-slots.js';
import { PENDING_HOLD_MINUTES } from '../collection/collection.service.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { EnteredDiscount } from '../storefront/basket-pricing.js';
import { CODE, type DiscountSettings, type DiscountView, type NewDiscount } from './discounts.schemas.js';

const select = {
  id: true,
  code: true,
  kind: true,
  value: true,
  minSpendPence: true,
  firstDay: true,
  lastDay: true,
  maxUses: true,
  isActive: true,
} as const satisfies Prisma.DiscountSelect;
type Row = Prisma.DiscountGetPayload<{ select: typeof select }>;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const toRow = ({ firstDay, lastDay, ...rest }: DiscountSettings) => ({
  ...rest,
  firstDay: toDate(firstDay),
  lastDay: lastDay === null ? null : toDate(lastDay),
});

function statusOf(d: Row, uses: number, today: string): DiscountView['status'] {
  if (!d.isActive) return 'off';
  if (d.lastDay && toDay(d.lastDay) < today) return 'ended';
  if (d.maxUses !== null && uses >= d.maxUses) return 'used_up';
  return toDay(d.firstDay) > today ? 'scheduled' : 'active';
}

/** Discount codes: admins manage them, the basket looks them up (ADR 0012). */
@Injectable()
export class DiscountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** What a customer's code does today, by the kitchen's clock. A code that isn't running yet looks like one that doesn't exist. */
  async find(
    tenantId: string,
    code: string,
    timeZone: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<EnteredDiscount & { id?: string }> {
    const row = CODE.test(code) ? await db.discount.findUnique({ where: { tenantId_code: { tenantId, code } }, select }) : null;
    if (!row) return { code, problem: 'This code isn’t valid.' };
    const uses = row.maxUses === null ? 0 : await db.order.count({ where: this.countsAsUse(tenantId, row.id) });
    switch (statusOf(row, uses, localTime(this.clock.now(), timeZone).date)) {
      case 'active':
        return { code, id: row.id, rule: { kind: row.kind, value: row.value, minSpendPence: row.minSpendPence } };
      case 'ended':
        return { code, problem: 'This code has ended.' };
      case 'used_up':
        return { code, problem: 'This code has been used up.' };
      default:
        return { code, problem: 'This code isn’t valid.' };
    }
  }

  /** One checkout at a time per code until the transaction ends, so its last use can't go to two customers. */
  async lock(tx: Prisma.TransactionClient, tenantId: string, code: string): Promise<void> {
    if (CODE.test(code)) await tx.$queryRaw`SELECT 1 FROM discounts WHERE tenant_id = ${tenantId}::uuid AND code = ${code} FOR NO KEY UPDATE`;
  }

  async list(tenantId: string): Promise<DiscountView[]> {
    return this.views(tenantId, await this.prisma.discount.findMany({ where: { tenantId }, orderBy: { id: 'desc' }, select }));
  }

  async get(tenantId: string, id: string): Promise<DiscountView> {
    const row = await this.prisma.discount.findFirst({ where: { tenantId, id }, select });
    if (!row) throw ApiError.notFound('Discount');
    return (await this.views(tenantId, [row]))[0];
  }

  async create({ tenantId, userId }: AuthContext, { code, ...settings }: NewDiscount): Promise<DiscountView> {
    try {
      const { id } = await this.prisma.$transaction(async (tx) => {
        const row = await tx.discount.create({ data: { tenantId, code, ...toRow(settings) }, select: { id: true } });
        const changes = { code, ...settings };
        await this.audit.record({ tenantId, actorUserId: userId, action: 'discount.created', entityType: 'discount', entityId: row.id, changes }, tx);
        return row;
      });
      return this.get(tenantId, id);
    } catch (error) {
      if (prismaErrorCode(error) === 'P2002') throw ApiError.conflict('This code already exists.');
      throw error;
    }
  }

  async update({ tenantId, userId }: AuthContext, id: string, settings: DiscountSettings): Promise<DiscountView> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.discount.updateMany({ where: { tenantId, id }, data: toRow(settings) });
      if (count === 0) throw ApiError.notFound('Discount');
      await this.audit.record({ tenantId, actorUserId: userId, action: 'discount.updated', entityType: 'discount', entityId: id, changes: { ...settings } }, tx);
    });
    return this.get(tenantId, id);
  }

  private async views(tenantId: string, rows: Row[]): Promise<DiscountView[]> {
    const kitchen = await this.prisma.location.findFirst({ where: { tenantId }, orderBy: { id: 'asc' }, select: { timeZone: true } });
    const today = localTime(this.clock.now(), kitchen?.timeZone ?? 'Europe/London').date;
    const used = await this.prisma.order.groupBy({
      by: ['discountId'],
      where: { tenantId, discountId: { in: rows.map((r) => r.id) }, status: { notIn: ['pending_payment', 'cancelled'] } },
      _count: true,
      _sum: { discountPence: true },
    });
    const byId = new Map(used.map((u) => [u.discountId, u]));
    return rows.map((r) => {
      const timesUsed = byId.get(r.id)?._count ?? 0;
      return {
        ...r,
        firstDay: toDay(r.firstDay),
        lastDay: r.lastDay && toDay(r.lastDay),
        status: statusOf(r, timesUsed, today),
        timesUsed,
        givenPence: byId.get(r.id)?._sum.discountPence ?? 0,
      };
    });
  }

  /** Paid orders, and those still being paid: like collection times, these hold their place for a few minutes. */
  private countsAsUse(tenantId: string, discountId: string): Prisma.OrderWhereInput {
    const heldSince = new Date(this.clock.now().getTime() - PENDING_HOLD_MINUTES * 60_000);
    return {
      tenantId,
      discountId,
      OR: [{ status: { notIn: ['cancelled', 'pending_payment'] } }, { status: 'pending_payment', createdAt: { gte: heldSince } }],
    };
  }
}
