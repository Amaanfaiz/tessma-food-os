import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types.js';
import { localTime } from '../collection/collection-slots.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SalesReport, SalesReportQuery, SalesTotals } from './reports.schemas.js';

const DAY = 24 * 60 * 60_000;
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Sums come back as double precision: exact for whole pence, and a plain number in JavaScript. */
const ORDERS_AND_SALES = Prisma.sql`COUNT(*)::int AS "orders", COALESCE(SUM(o.total_pence), 0)::float8 AS "salesPence"`;
const TOTALS = Prisma.sql`${ORDERS_AND_SALES}, COALESCE(SUM(o.vat_pence), 0)::float8 AS "vatPence", COALESCE(SUM(o.discount_pence + o.offer_pence + o.points_pence), 0)::float8 AS "discountPence", COALESCE(SUM(o.delivery_fee_pence), 0)::float8 AS "deliveryPence"`;

/**
 * Sales figures, worked out from the orders themselves (ADR 0010). A sale is a paid order, on the day
 * it was placed by its own kitchen's clock.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async sales({ tenantId, locationIds, brandId }: AuthContext, { days, locationId }: SalesReportQuery): Promise<SalesReport> {
    if (locationId && locationIds && !locationIds.includes(locationId)) throw ApiError.notFound('Location');
    /** The kitchens to count; null = all of them. */
    const only = locationId ? [locationId] : locationIds;
    const now = this.clock.now();
    const kitchen = await this.prisma.location.findFirst({
      where: { tenantId, ...(only && { id: { in: only } }) },
      orderBy: { id: 'asc' },
      select: { timeZone: true },
    });
    if (!kitchen && locationId) throw ApiError.notFound('Location');
    // With kitchens in several time zones, "today" is the oldest kitchen's; each order still counts on its own kitchen's day.
    const to = localTime(now, kitchen?.timeZone ?? 'Europe/London').date;
    const from = addDays(to, 1 - days);

    const back = Math.max(days, 7); // compare with the same weekdays
    const localDate = Prisma.sql`(o.created_at AT TIME ZONE l.time_zone)::date`;
    /** For one brand, an order is only its dishes: the other brands' part and the delivery fee stay out of every figure. */
    const orders = brandId
      ? Prisma.sql`(
          SELECT w.id, w.tenant_id, w.location_id, w.status, w.created_at,
            SUM(d.line_total_pence - d.discount_pence) AS total_pence,
            SUM(ROUND((d.line_total_pence - d.discount_pence)::numeric * d.vat_rate_bps / (10000 + d.vat_rate_bps))) AS vat_pence,
            SUM(d.discount_pence) AS discount_pence, 0 AS offer_pence, 0 AS points_pence, 0 AS delivery_fee_pence
          FROM orders w JOIN order_lines d ON d.tenant_id = w.tenant_id AND d.order_id = w.id AND d.brand_id = ${brandId}::uuid
          WHERE w.tenant_id = ${tenantId}::uuid
          GROUP BY w.id, w.tenant_id, w.location_id, w.status, w.created_at)`
      : Prisma.sql`orders`;
    /** Paid orders with their kitchen, from one local date to another. The plain time limits let the index do the work. */
    const paidOrders = (first: string, last: string, until: Date) => Prisma.sql`
      ${orders} o JOIN locations l ON l.tenant_id = o.tenant_id AND l.id = o.location_id
      WHERE o.tenant_id = ${tenantId}::uuid
        AND o.status NOT IN ('pending_payment', 'cancelled')
        AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.tenant_id = o.tenant_id AND y.order_id = o.id AND y.status = 'pending') -- to pay at pickup
        AND o.created_at >= ${new Date(Date.parse(`${first}T00:00:00Z`) - DAY)}
        AND o.created_at <= ${until}
        AND ${localDate} BETWEEN ${first}::date AND ${last}::date
        ${only ? Prisma.sql`AND o.location_id = ANY(${only}::uuid[])` : Prisma.empty}`;
    const paid = Prisma.sql`SELECT o.*, l.name AS location_name, ${localDate} AS local_date FROM ${paidOrders(from, to, now)}`;
    const lines = Prisma.sql`(${paid}) o
      JOIN order_lines n ON n.tenant_id = o.tenant_id AND n.order_id = o.id ${brandId ? Prisma.sql`AND n.brand_id = ${brandId}::uuid` : Prisma.empty}
      JOIN brands b ON b.tenant_id = n.tenant_id AND b.id = n.brand_id`;

    // One snapshot for all of them, so an order that arrives halfway can't make the parts disagree.
    const [totals, previous, byDay, brands, locations, products] = await this.prisma.$transaction(
      [
        this.prisma.$queryRaw<SalesTotals[]>`SELECT ${TOTALS} FROM (${paid}) o`,
        this.prisma.$queryRaw<SalesTotals[]>`
          SELECT ${TOTALS} FROM ${paidOrders(addDays(from, -back), addDays(to, -back), new Date(now.getTime() - back * DAY))}`,
        this.prisma.$queryRaw<SalesReport['days']>`
          SELECT to_char(o.local_date, 'YYYY-MM-DD') AS "date", ${ORDERS_AND_SALES} FROM (${paid}) o GROUP BY o.local_date`,
        this.prisma.$queryRaw<SalesReport['brands']>`
          SELECT b.id, b.name, COUNT(DISTINCT o.id)::int AS "orders", SUM(n.line_total_pence - n.discount_pence)::float8 AS "salesPence"
          FROM ${lines} GROUP BY b.id, b.name ORDER BY "salesPence" DESC, b.name`,
        this.prisma.$queryRaw<SalesReport['locations']>`
          SELECT o.location_id AS "id", o.location_name AS "name", ${ORDERS_AND_SALES}
          FROM (${paid}) o GROUP BY o.location_id, o.location_name ORDER BY "salesPence" DESC, "name"`,
        // By product, not by the name on the order: a renamed dish stays one line, under its current name.
        this.prisma.$queryRaw<SalesReport['products']>`
          SELECT p.id, p.name, b.name AS "brandName", SUM(n.quantity)::int AS "quantity", SUM(n.line_total_pence - n.discount_pence)::float8 AS "salesPence"
          FROM ${lines} JOIN products p ON p.tenant_id = n.tenant_id AND p.id = n.product_id
          GROUP BY p.id, p.name, b.name ORDER BY "salesPence" DESC, p.name LIMIT 10`,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const sold = new Map(byDay.map((d) => [d.date, d]));
    return {
      from,
      to,
      totals: totals[0],
      previous: previous[0],
      days: Array.from({ length: days }, (_, i) => {
        const date = addDays(from, i);
        return sold.get(date) ?? { date, orders: 0, salesPence: 0 };
      }),
      brands,
      locations,
      products,
    };
  }
}
