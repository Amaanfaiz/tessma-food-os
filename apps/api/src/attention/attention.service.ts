import { Injectable } from '@nestjs/common';
import { ownOrders, type AuthContext } from '../auth/auth.types.js';
import { ordersOffNow, ordersOffSelect } from '../collection/orders-off.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import { LOW_RATING } from '../feedback/feedback.schemas.js';
import type { Prisma } from '../generated/prisma/client.js';
import { KitchenDishesService } from '../menu/kitchen-dishes.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ORDER_KINDS, type AttentionEnquiry, type AttentionGroup, type AttentionOrder, type OrderKind } from './attention.schemas.js';
import { ACCEPT_MINUTES, orderAttention } from './order-attention.js';

/** Lines per kind; the rest is a number. */
export const SHOWN = 5;
/** More than this many orders in trouble at once is one big problem, not a longer list. */
const MOST_ORDERS = 500;

const enquirySelect = {
  id: true,
  eventType: true,
  eventDate: true,
  guests: true,
  quotes: { select: { version: true, answer: true, totalPence: true }, orderBy: { version: 'desc' }, take: 1 },
} as const satisfies Prisma.CateringEnquirySelect;

const toEnquiry = ({ id, eventType, eventDate, guests, quotes: [quote] }: Prisma.CateringEnquiryGetPayload<{ select: typeof enquirySelect }>): AttentionEnquiry => ({
  id,
  reference: orderReference(id),
  eventType,
  eventDate: eventDate.toISOString().slice(0, 10),
  guests,
  answer: quote?.answer ? { answer: quote.answer, version: quote.version, totalPence: quote.totalPence } : null,
});

/** What somebody has to do now (ADR 0026). Worked out each time, so a line is gone as soon as its problem is. */
@Injectable()
export class AttentionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly dishes: KitchenDishesService,
  ) {}

  /** Everyone: the orders of their own kitchens. Managers: also their ratings. Admins: also prices to approve and catering, which only they can open. */
  async list(auth: AuthContext): Promise<AttentionGroup[]> {
    const groups = await Promise.all([this.orders(auth), this.kitchens(auth), auth.role === 'admin' ? this.prices(auth.tenantId) : [], auth.role === 'kitchen' ? [] : this.ratings(auth), auth.role === 'admin' ? this.catering(auth.tenantId) : []]);
    return groups.flat().filter((g) => g.count > 0);
  }

  private async orders(auth: AuthContext): Promise<AttentionGroup[]> {
    const now = this.clock.now();
    const rows = await this.prisma.order.findMany({
      where: {
        ...ownOrders(auth),
        // Roughly; orderAttention decides.
        OR: [
          { status: 'placed', createdAt: { lte: new Date(now.getTime() - ACCEPT_MINUTES * 60_000) } },
          { status: { in: ['accepted', 'preparing'] }, collectionAt: { lt: now } },
          { status: { in: ['ready', 'out_for_delivery'] }, deliverUntil: { lt: now } },
          { status: 'ready', deliveryProblem: { not: null } },
          { status: 'cancelled', payment: { is: { status: { in: ['succeeded', 'authorized'] }, refundedAt: null } } },
          { status: { in: ['accepted', 'preparing', 'ready', 'out_for_delivery'] }, payment: { is: { status: 'failed' } } },
        ],
      },
      orderBy: [{ collectionAt: 'asc' }, { id: 'asc' }],
      take: MOST_ORDERS,
      select: {
        id: true,
        status: true,
        createdAt: true,
        collectionAt: true,
        deliverUntil: true,
        deliveryProblem: true,
        totalPence: true,
        payment: { select: { status: true, refundedAt: true } },
        location: { select: { id: true, name: true, timeZone: true, collectionLeadMinutes: true } },
      },
    });
    const found = new Map<OrderKind, AttentionOrder[]>(ORDER_KINDS.map((kind) => [kind, []]));
    for (const { location, ...o } of rows) {
      const kind = orderAttention({ ...o, leadMinutes: location.collectionLeadMinutes }, now);
      if (!kind) continue;
      found.get(kind)?.push({
        id: o.id,
        reference: orderReference(o.id),
        locationId: location.id,
        locationName: location.name,
        timeZone: location.timeZone,
        dueAt: ((kind === 'late_delivery' && o.deliverUntil) || o.collectionAt).toISOString(),
        totalPence: o.totalPence,
        deliveryProblem: o.deliveryProblem,
      });
    }
    return [...found].map(([kind, items]) => ({ kind, count: items.length, items: items.slice(0, SHOWN) }));
  }

  private async kitchens({ tenantId, locationIds }: AuthContext): Promise<AttentionGroup[]> {
    const rows = await this.prisma.location.findMany({
      where: { tenantId, isActive: true, ordersOff: true, ...(locationIds && { id: { in: locationIds } }) },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, timeZone: true, ...ordersOffSelect },
    });
    const items = rows.flatMap(({ id, name, timeZone, ...row }) => {
      const off = ordersOffNow(row, this.clock.now());
      return off ? [{ id, name, timeZone, until: off.until }] : [];
    });
    return [{ kind: 'orders_off', count: items.length, items: items.slice(0, SHOWN) }];
  }

  private async prices(tenantId: string): Promise<AttentionGroup[]> {
    const [items, count] = await Promise.all([this.dishes.requests(tenantId, SHOWN), this.prisma.kitchenPrice.count({ where: { tenantId, status: 'pending' } })]);
    return [
      {
        kind: 'price_request',
        count,
        items: items.map(({ id, dish, kitchen, nowPence, pricePence, brandPricePence }) => ({ id, dish, locationName: kitchen.name, nowPence, pricePence, brandPricePence })),
      },
    ];
  }

  private async ratings(auth: AuthContext): Promise<AttentionGroup[]> {
    const where = { tenantId: auth.tenantId, order: ownOrders(auth), handledAt: null, rating: { lte: LOW_RATING } };
    const [ratings, count] = await Promise.all([
      this.prisma.orderFeedback.findMany({
        where,
        orderBy: { id: 'asc' },
        take: SHOWN,
        select: { rating: true, order: { select: { id: true, location: { select: { name: true } } } } },
      }),
      this.prisma.orderFeedback.count({ where }),
    ]);
    return [
      { kind: 'low_rating', count, items: ratings.map(({ rating, order }) => ({ id: order.id, reference: orderReference(order.id), locationName: order.location.name, rating })) },
    ];
  }

  private async catering(tenantId: string): Promise<AttentionGroup[]> {
    const isNew = { tenantId, status: 'new' as const };
    const [answeredIds, enquiries, enquiryCount] = await Promise.all([
      // The last thing that happened was the customer answering: no member of staff has followed it up yet.
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT e.id FROM catering_enquiries e
        CROSS JOIN LATERAL (
          SELECT v.actor_user_id FROM catering_enquiry_events v
          WHERE v.tenant_id = e.tenant_id AND v.enquiry_id = e.id
          ORDER BY v.created_at DESC, v.id DESC LIMIT 1
        ) latest
        WHERE e.tenant_id = ${tenantId}::uuid AND latest.actor_user_id IS NULL
        ORDER BY e.event_date, e.id`,
      this.prisma.cateringEnquiry.findMany({ where: isNew, orderBy: [{ eventDate: 'asc' }, { id: 'asc' }], take: SHOWN, select: enquirySelect }),
      this.prisma.cateringEnquiry.count({ where: isNew }),
    ]);
    const answered = await this.prisma.cateringEnquiry.findMany({
      where: { tenantId, id: { in: answeredIds.slice(0, SHOWN).map((e) => e.id) } },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
      select: enquirySelect,
    });
    return [
      { kind: 'quote_answered', count: answeredIds.length, items: answered.map(toEnquiry) },
      { kind: 'new_enquiry', count: enquiryCount, items: enquiries.map(toEnquiry) },
    ];
  }
}
