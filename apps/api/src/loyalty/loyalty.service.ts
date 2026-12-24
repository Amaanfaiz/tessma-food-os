import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { localTime } from '../collection/collection-slots.js';
import { PENDING_HOLD_MINUTES } from '../collection/collection.service.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import type { CustomerContext } from '../customers/customers.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Rewards } from '../storefront/basket-pricing.js';
import { SUGGESTED, type LoyaltyRules, type Perks, type RewardsView } from './loyalty.schemas.js';
import { bestOffer, ordersToGo } from './offers.js';

/** Less than a year, so the same birthday a year later always counts, however many days around it are allowed. */
const BIRTHDAY_ONCE_IN_DAYS = 340;

/**
 * Points and automatic offers (ADR 0016). There is no stored balance: it is added up from the
 * customer's orders, so a cancelled order can't leave its points behind.
 */
@Injectable()
export class LoyaltyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async rules(tenantId: string, db: Prisma.TransactionClient = this.prisma): Promise<LoyaltyRules> {
    const row = await db.loyaltySettings.findUnique({ where: { tenantId }, omit: { tenantId: true } });
    return row ?? SUGGESTED;
  }

  async update({ tenantId, userId }: AuthContext, rules: LoyaltyRules): Promise<LoyaltyRules> {
    await this.prisma.$transaction(async (tx) => {
      await tx.loyaltySettings.upsert({ where: { tenantId }, create: { tenantId, ...rules }, update: rules });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'loyalty.updated', entityType: 'loyalty_settings', entityId: tenantId, changes: { ...rules } }, tx);
    });
    return this.rules(tenantId);
  }

  /** One checkout at a time per customer until the transaction ends, so points and offers can't be used twice. */
  async lock(tx: Prisma.TransactionClient, tenantId: string, customerId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM customers WHERE tenant_id = ${tenantId}::uuid AND id = ${customerId}::uuid FOR NO KEY UPDATE`;
  }

  /** For pricing a basket now. A guest only learns what the order would earn. */
  async rewards(tenantId: string, customerId: string | null, timeZone: string, use: boolean, db: Prisma.TransactionClient = this.prisma): Promise<Rewards | null> {
    const rules = await this.rules(tenantId, db);
    if (!rules.isActive) return null;
    const { pointsPerPound, rewardPoints, rewardPence } = rules;
    if (!customerId) return { pointsPerPound, offer: null, points: null };
    const { balance, offer } = await this.standing(tenantId, customerId, timeZone, rules, db);
    return { pointsPerPound, offer, points: { balance, rewardPoints, rewardPence, use } };
  }

  /** Shown next to the form for a new account. null = no loyalty here. */
  async perks(tenantSlug: string): Promise<Perks | null> {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true } });
    if (!tenant) throw ApiError.notFound('Kitchen');
    const { isActive, pointsPerPound, birthdayPercent, nthOrder, nthOrderPercent } = await this.rules(tenant.id);
    if (!isActive) return null;
    return {
      pointsPerPound,
      birthdayPercent: birthdayPercent || null,
      nthOrder: nthOrderPercent > 0 ? { every: nthOrder, percent: nthOrderPercent } : null,
    };
  }

  /** For the customer's account page. null = no loyalty here. */
  async view({ tenantId, customerId }: CustomerContext): Promise<RewardsView | null> {
    const rules = await this.rules(tenantId);
    if (!rules.isActive) return null;
    const kitchen = await this.prisma.location.findFirst({ where: { tenantId }, orderBy: { id: 'asc' }, select: { timeZone: true } });
    const { balance, offer, ordersSoFar } = await this.standing(tenantId, customerId, kitchen?.timeZone ?? 'Europe/London', rules, this.prisma);
    const { pointsPerPound, rewardPoints, rewardPence, birthdayPercent, nthOrder: every, nthOrderPercent: percent } = rules;
    return {
      pointsPerPound,
      rewardPoints,
      rewardPence,
      balance,
      offer,
      nthOrder: percent > 0 ? { every, percent, ordersToGo: ordersToGo(ordersSoFar, every) } : null,
      birthdayPercent,
    };
  }

  /** For staff: only the points, not a birthday offer, which would give the birthday away. null = no loyalty here. */
  async balance(tenantId: string, customerId: string): Promise<number | null> {
    const rules = await this.rules(tenantId);
    return rules.isActive ? (await this.standing(tenantId, customerId, 'Europe/London', rules, this.prisma)).balance : null;
  }

  private async standing(tenantId: string, customerId: string, timeZone: string, rules: LoyaltyRules, db: Prisma.TransactionClient) {
    const now = this.clock.now();
    const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
    // Paid orders, and those still being paid: like a discount code, these hold what they use for a few minutes.
    const counts: Prisma.OrderWhereInput = {
      tenantId,
      customerId,
      OR: [
        { status: { notIn: ['cancelled', 'pending_payment'] } },
        { status: 'pending_payment', createdAt: { gte: new Date(now.getTime() - PENDING_HOLD_MINUTES * 60_000) } },
      ],
    };
    const earned = await db.order.aggregate({ where: { tenantId, customerId, status: 'completed' }, _sum: { pointsEarned: true } });
    const used = await db.order.aggregate({ where: counts, _sum: { pointsUsed: true }, _count: true });
    const birthdays = await db.order.count({ where: { ...counts, offerKind: 'birthday', createdAt: { gte: daysAgo(BIRTHDAY_ONCE_IN_DAYS) } } });
    const { birthDay, birthMonth } = await db.customer.findFirstOrThrow({ where: { tenantId, id: customerId }, select: { birthDay: true, birthMonth: true } });
    const customer = {
      ordersSoFar: used._count,
      birthday: birthDay && birthMonth ? { day: birthDay, month: birthMonth } : null,
      birthdayUsed: birthdays > 0,
    };
    return {
      balance: (earned._sum.pointsEarned ?? 0) - (used._sum.pointsUsed ?? 0),
      ordersSoFar: customer.ordersSoFar,
      offer: bestOffer(rules, customer, localTime(now, timeZone).date),
    };
  }
}
