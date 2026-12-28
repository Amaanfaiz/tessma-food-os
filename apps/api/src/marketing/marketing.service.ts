import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { localTime } from '../collection/collection-slots.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { DiscountsService } from '../discounts/discounts.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { MarketingKind } from '../generated/prisma/enums.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DAYS,
  KINDS,
  MARKETING_LIMITS,
  SUGGESTED,
  type ListMessages,
  type MarketingRuleInput,
  type MarketingRuleView,
  type MarketingView,
  type PreparedPage,
  type RuleProblem,
} from './marketing.schemas.js';
import { birthdaysAhead, fill, firstName, stopLine, uses, wordsProblem, type Fill } from './message-text.js';

const DAY = 86_400_000;
/** Less than a year, so changing the birthday in the account doesn't bring a second message. */
const BIRTHDAY_ONCE_IN_DAYS = 340;

type Db = Prisma.TransactionClient;
type Due = { id: string; name: string; byEmail: boolean; occasion: string };
/** What is the same for everyone in a shop. */
type Shop = { tenantId: string; business: string; today: string; timeZone: string; birthdayPercent: number };

const invalid = (path: string, message: string) => new ApiError(400, 'validation_failed', 'Some values are not valid.', [{ path, message }]);

/**
 * Automatic messages, up to the moment of sending (ADR 0029). They are written and kept; nothing leaves
 * this system, because there is no email or text provider yet.
 */
@Injectable()
export class MarketingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loyalty: LoyaltyService,
    private readonly discounts: DiscountsService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async view(tenantId: string): Promise<MarketingView> {
    const shop = await this.shop(tenantId, this.prisma);
    const rules = await this.rules(tenantId, this.prisma);
    const prepared = await this.prisma.marketingMessage.groupBy({ by: ['kind'], where: { tenantId }, _count: true });
    const views: MarketingRuleView[] = [];
    for (const kind of KINDS) {
      const rule = rules[kind];
      const { problem, code } = await this.check(shop, rule, this.prisma);
      const values = this.values(shop, 'Sam', code);
      views.push({
        ...rule,
        kind,
        daysRange: DAYS[kind],
        problem,
        dueNow: (await this.due(shop, kind, rule.days, this.prisma)).length,
        prepared: prepared.find((p) => p.kind === kind)?._count ?? 0,
        example: { subject: fill(rule.subject, values), body: this.body(shop, rule, values) },
      });
    }
    return { rules: views, limits: MARKETING_LIMITS };
  }

  async update({ tenantId, userId }: AuthContext, kind: MarketingKind, rule: MarketingRuleInput): Promise<MarketingView> {
    const { min, max } = DAYS[kind];
    if (rule.days < min || rule.days > max) throw invalid('days', `Enter ${min} to ${max}.`);
    for (const field of ['subject', 'text'] as const) {
      const problem = wordsProblem(kind, rule[field]);
      if (problem) throw invalid(field, problem);
    }
    const namesCode = uses(rule.subject, 'code') || uses(rule.text, 'code');
    if (namesCode && !rule.discountId) throw invalid('discountId', 'Choose the discount code that {code} stands for.');
    if (!namesCode && rule.discountId) throw invalid('text', 'Put {code} where the discount code should be.');
    await this.prisma.$transaction(async (tx) => {
      // Of this shop only: another shop's code looks like one that doesn't exist.
      const code = rule.discountId ? await tx.discount.findFirst({ where: { tenantId, id: rule.discountId }, select: { code: true } }) : null;
      if (rule.discountId && !code) throw invalid('discountId', 'This discount code doesn’t exist.');
      await tx.marketingRule.upsert({ where: { tenantId_kind: { tenantId, kind } }, create: { tenantId, kind, ...rule }, update: rule });
      const { discountId: _, ...saved } = rule;
      await this.audit.record({ tenantId, actorUserId: userId, action: 'marketing.updated', entityType: 'marketing_rule', entityId: tenantId, changes: { kind, ...saved, code: code?.code ?? null } }, tx);
    });
    return this.view(tenantId);
  }

  /** An admin who doesn't want to wait for the timer. */
  async runNow({ tenantId, userId }: AuthContext): Promise<{ prepared: number }> {
    const prepared = await this.prepare(tenantId);
    await this.audit.record({ tenantId, actorUserId: userId, action: 'marketing.run', entityType: 'marketing_rule', entityId: tenantId, changes: { messages: prepared } });
    return { prepared };
  }

  /** Writes every message that is due. Running it twice, or twice at once, changes nothing. */
  async prepare(tenantId: string): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        // One at a time per shop, or two runs could each give someone "their one message this week".
        await tx.$queryRaw`SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid FOR NO KEY UPDATE`;
        const shop = await this.shop(tenantId, tx);
        const rules = await this.rules(tenantId, tx);
        let prepared = 0;
        for (const kind of KINDS) {
          const rule = rules[kind];
          if (!rule.isActive) continue;
          const { problem, code } = await this.check(shop, rule, tx);
          if (problem) continue; // never a code that doesn't work, or a birthday offer that isn't there
          const createdAt = this.clock.now();
          const data = (await this.due(shop, kind, rule.days, tx)).map(({ id: customerId, name, byEmail, occasion }) => {
            const values = this.values(shop, firstName(name), code);
            return { tenantId, customerId, kind, occasion, createdAt, channel: byEmail ? ('email' as const) : ('sms' as const), subject: byEmail ? fill(rule.subject, values) : null, body: this.body(shop, rule, values) };
          });
          prepared += (await tx.marketingMessage.createMany({ data, skipDuplicates: true })).count;
        }
        return prepared;
      },
      { timeout: 30_000 },
    );
  }

  async messages(tenantId: string, { cursor, limit }: ListMessages): Promise<PreparedPage> {
    const rows = await this.prisma.marketingMessage.findMany({
      where: { tenantId, ...(cursor && { id: { lt: cursor } }) },
      orderBy: { id: 'desc' }, // ids are made in order of time
      take: limit + 1,
      select: { id: true, kind: true, channel: true, createdAt: true, subject: true, body: true, customer: { select: { id: true, name: true } } },
    });
    const page = rows.slice(0, limit);
    return {
      messages: page.map(({ createdAt, ...m }) => ({ ...m, at: createdAt.toISOString(), ...(m.kind === 'birthday' && { customer: null, subject: null, body: null }) })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  private async shop(tenantId: string, db: Db): Promise<Shop> {
    const { name } = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } });
    const kitchen = await db.location.findFirst({ where: { tenantId }, orderBy: { id: 'asc' }, select: { timeZone: true } });
    const timeZone = kitchen?.timeZone ?? 'Europe/London';
    const { isActive, birthdayPercent } = await this.loyalty.rules(tenantId, db);
    return { tenantId, business: name, timeZone, today: localTime(this.clock.now(), timeZone).date, birthdayPercent: isActive ? birthdayPercent : 0 };
  }

  private async rules(tenantId: string, db: Db): Promise<Record<MarketingKind, MarketingRuleInput>> {
    const rows = await db.marketingRule.findMany({ where: { tenantId }, omit: { tenantId: true } });
    return { ...SUGGESTED, ...Object.fromEntries(rows.map(({ kind, ...rule }) => [kind, rule])) };
  }

  private async check(shop: Shop, rule: MarketingRuleInput, db: Db): Promise<{ problem: RuleProblem | null; code: string }> {
    const row = rule.discountId ? await db.discount.findFirst({ where: { tenantId: shop.tenantId, id: rule.discountId }, select: { code: true } }) : null;
    const code = row?.code ?? '';
    if (row && 'problem' in (await this.discounts.find(shop.tenantId, code, shop.timeZone, db))) return { problem: 'code_not_active', code };
    const promises = uses(rule.subject, 'percent') || uses(rule.text, 'percent');
    return { problem: promises && shop.birthdayPercent === 0 ? 'no_birthday_offer' : null, code };
  }

  private values = (shop: Shop, name: string, code: string): Fill => ({ name, business: shop.business, code, percent: String(shop.birthdayPercent) });
  private body = (shop: Shop, rule: MarketingRuleInput, values: Fill) => `${fill(rule.text, values)}\n\n${stopLine(shop.business)}`;

  /** Who should get it now: only people who said yes, by email if they may be emailed, otherwise by text. */
  private due({ tenantId, today }: Shop, kind: MarketingKind, days: number, db: Db): Promise<Due[]> {
    const daysAgo = (n: number) => new Date(this.clock.now().getTime() - n * DAY);
    const { oneInDays, welcomeLateDays, awayUntilDays } = MARKETING_LIMITS;
    const has = (what: Prisma.Sql) => Prisma.sql`EXISTS (SELECT 1 FROM marketing_messages m WHERE m.tenant_id = c.tenant_id AND m.customer_id = c.id AND ${what})`;
    const quiet = Prisma.sql`NOT ${has(Prisma.sql`m.created_at > ${daysAgo(oneInDays)}`)}`;
    const select = (occasion: Prisma.Sql, from: Prisma.Sql, where: Prisma.Sql) => db.$queryRaw<Due[]>`
      SELECT c.id, c.name, c.offers_email AS "byEmail", ${occasion} AS occasion
      FROM customers c ${from}
      WHERE c.tenant_id = ${tenantId}::uuid AND (c.offers_email OR (c.offers_sms AND c.phone IS NOT NULL)) AND ${where}
      ORDER BY c.id`;
    switch (kind) {
      case 'welcome':
        return select(
          Prisma.sql`'welcome'`,
          Prisma.empty,
          Prisma.sql`c.created_at <= ${daysAgo(days)} AND c.created_at > ${daysAgo(days + welcomeLateDays)} AND ${quiet} AND NOT ${has(Prisma.sql`m.kind = 'welcome'`)}`,
        );
      case 'birthday': {
        const dates = birthdaysAhead(today, days).map((d) => Prisma.sql`(${d.day}::int, ${d.month}::int, ${d.year}::int)`);
        return select(
          Prisma.sql`b.year::text`,
          Prisma.sql`JOIN (VALUES ${Prisma.join(dates)}) AS b(day, month, year) ON b.day = c.birth_day AND b.month = c.birth_month`,
          Prisma.sql`NOT ${has(Prisma.sql`m.kind = 'birthday' AND m.created_at > ${daysAgo(BIRTHDAY_ONCE_IN_DAYS)}`)}`,
        );
      }
      case 'away':
        return select(
          Prisma.sql`s.id::text`,
          Prisma.sql`CROSS JOIN LATERAL (
            SELECT o.id, o.created_at FROM orders o
            WHERE o.tenant_id = c.tenant_id AND o.customer_id = c.id AND o.status NOT IN ('pending_payment', 'cancelled')
            ORDER BY o.created_at DESC LIMIT 1
          ) s`,
          Prisma.sql`s.created_at < ${daysAgo(days)} AND s.created_at > ${daysAgo(awayUntilDays)} AND ${quiet} AND NOT ${has(Prisma.sql`m.kind = 'away' AND m.created_at > s.created_at`)}`,
        );
    }
  }
}
