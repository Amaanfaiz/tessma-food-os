import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import { offerWording, setConsent } from '../customers/offer-consent.js';
import { Prisma } from '../generated/prisma/client.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GROUP_RULES, type CustomerDetail, type CustomerPage, type CustomerSummary, type SearchCustomers, type StopOffers } from './customer-list.schemas.js';

const DAY = 86_400_000;
const RECENT_ORDERS = 10;
/** The same orders that count as sales (ADR 0010). */
const PAID = { notIn: ['pending_payment', 'cancelled'] } satisfies Prisma.EnumOrderStatusFilter;

type Row = { id: string; name: string; email: string; phone: string | null; joinedAt: Date; offersEmail: boolean; offersSms: boolean; orders: number; spentPence: number; lastOrderAt: Date | null };
const toSummary = ({ joinedAt, lastOrderAt, offersEmail, offersSms, ...c }: Row): CustomerSummary => ({
  ...c,
  joinedAt: joinedAt.toISOString(),
  lastOrderAt: lastOrderAt?.toISOString() ?? null,
  offers: { email: offersEmail, sms: offersSms },
});

/** Everyone with an account, for admins (ADR 0023). Guests aren't here: nothing proves whose order that was (ADR 0015). */
@Injectable()
export class CustomerListService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loyalty: LoyaltyService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Newest account first. Totals are added up from the orders, so they are always right. */
  async search(tenantId: string, { view, search, cursor, limit }: SearchCustomers): Promise<CustomerPage> {
    const rows = await this.rows(
      Prisma.sql`c.tenant_id = ${tenantId}::uuid ${cursor ? Prisma.sql`AND c.id < ${cursor}::uuid` : Prisma.empty} AND ${this.inView(view)} AND ${matches(search)}`,
      limit + 1,
    );
    const page = rows.slice(0, limit);
    return { customers: page.map(toSummary), nextCursor: rows.length > limit ? page[page.length - 1].id : null, rules: GROUP_RULES };
  }

  async get(tenantId: string, customerId: string): Promise<CustomerDetail> {
    const [row] = await this.rows(Prisma.sql`c.tenant_id = ${tenantId}::uuid AND c.id = ${customerId}::uuid`, 1);
    if (!row) throw ApiError.notFound('Customer');
    const [favourite] = await this.prisma.$queryRaw<{ name: string }[]>`
      SELECT b.name FROM orders o
      JOIN order_lines n ON n.tenant_id = o.tenant_id AND n.order_id = o.id
      JOIN brands b ON b.tenant_id = n.tenant_id AND b.id = n.brand_id
      WHERE o.tenant_id = ${tenantId}::uuid AND o.customer_id = ${customerId}::uuid AND o.status NOT IN ('pending_payment', 'cancelled')
      GROUP BY b.id, b.name ORDER BY COUNT(DISTINCT o.id) DESC, SUM(n.quantity) DESC, b.name LIMIT 1`;
    const orders = await this.prisma.order.findMany({
      // As in the customer's own account: cancelled ones too, but not attempts that were never paid.
      where: { tenantId, customerId, OR: [{ status: PAID }, { cancelReason: { not: null } }] },
      orderBy: { id: 'desc' },
      take: RECENT_ORDERS,
      select: {
        id: true,
        status: true,
        fulfilment: true,
        createdAt: true,
        totalPence: true,
        location: { select: { name: true } },
        lines: { orderBy: { id: 'asc' }, select: { brand: { select: { name: true } } } },
      },
    });
    const consents = await this.prisma.offerConsent.findMany({
      where: { tenantId, customerId },
      orderBy: { id: 'desc' },
      select: { channel: true, granted: true, wording: true, source: true, createdAt: true, actor: { select: { name: true } } },
    });
    return {
      ...toSummary(row),
      favouriteBrand: favourite?.name ?? null,
      points: await this.loyalty.balance(tenantId, customerId),
      recentOrders: orders.map((o) => ({
        id: o.id,
        reference: orderReference(o.id),
        status: o.status,
        isDelivery: o.fulfilment === 'delivery',
        createdAt: o.createdAt.toISOString(),
        locationName: o.location.name,
        brandNames: [...new Set(o.lines.map((l) => l.brand.name))],
        totalPence: o.totalPence,
      })),
      consents: consents.map(({ actor, createdAt, ...c }) => ({ ...c, by: actor?.name ?? null, at: createdAt.toISOString() })),
    };
  }

  /** For someone who asks us to stop. Asking twice changes nothing. */
  async stopOffers({ tenantId, userId: actorUserId }: AuthContext, customerId: string, { channel }: StopOffers): Promise<CustomerDetail> {
    await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({ where: { tenantId, id: customerId }, select: { tenant: { select: { name: true } } } });
      if (!customer) throw ApiError.notFound('Customer');
      const wording = offerWording(customer.tenant.name)[channel];
      const changed = await setConsent(tx, { tenantId, customerId }, { channel, granted: false, wording, source: 'staff', actorUserId });
      if (changed) await this.audit.record({ tenantId, actorUserId, action: 'customer.offers_stopped', entityType: 'customer', entityId: customerId, changes: { channel } }, tx);
    });
    return this.get(tenantId, customerId);
  }

  private rows(where: Prisma.Sql, limit: number): Promise<Row[]> {
    const recent = new Date(this.clock.now().getTime() - GROUP_RULES.regularDays * DAY);
    return this.prisma.$queryRaw<Row[]>`
      SELECT c.id, c.name, c.email, c.phone, c.created_at AS "joinedAt", c.offers_email AS "offersEmail", c.offers_sms AS "offersSms",
        s.orders, s.spent AS "spentPence", s.last AS "lastOrderAt"
      FROM customers c
      CROSS JOIN LATERAL (
        SELECT COUNT(*)::int AS orders, COALESCE(SUM(o.total_pence), 0)::float8 AS spent, MAX(o.created_at) AS last,
          COUNT(*) FILTER (WHERE o.created_at >= ${recent}) AS recent
        FROM orders o
        WHERE o.tenant_id = c.tenant_id AND o.customer_id = c.id AND o.status NOT IN ('pending_payment', 'cancelled')
      ) s
      WHERE ${where} ORDER BY c.id DESC LIMIT ${limit}`;
  }

  private inView(view: SearchCustomers['view']): Prisma.Sql {
    const daysAgo = (days: number) => new Date(this.clock.now().getTime() - days * DAY);
    switch (view) {
      case 'all':
        return Prisma.sql`TRUE`;
      case 'regular':
        return Prisma.sql`s.recent >= ${GROUP_RULES.regularOrders}`;
      case 'new':
        return Prisma.sql`c.created_at >= ${daysAgo(GROUP_RULES.newDays)}`;
      case 'away':
        return Prisma.sql`s.last < ${daysAgo(GROUP_RULES.awayDays)}`; // someone who never ordered isn't away
      case 'email':
        return Prisma.sql`c.offers_email`;
      case 'sms':
        return Prisma.sql`(c.offers_sms AND c.phone IS NOT NULL)`; // no number, no text
    }
  }
}

/** What was typed is text to look for: a % in it is just a %. */
const anywhere = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

function matches(search: string): Prisma.Sql {
  if (search === '') return Prisma.sql`TRUE`;
  // Numbers are stored as 07700900123 or +447700900123, whichever the customer typed: compare what they share.
  const digits = search.replace(/[\s()-]/g, '').replace(/^(\+44|0)/, '');
  const phone = /^\d{3,}$/.test(digits) ? Prisma.sql`OR c.phone LIKE ${anywhere(digits)}` : Prisma.empty;
  return Prisma.sql`(c.name ILIKE ${anywhere(search)} OR c.email ILIKE ${anywhere(search)} ${phone})`;
}
