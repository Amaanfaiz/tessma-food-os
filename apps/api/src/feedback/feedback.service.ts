import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ownOrders, type AuthContext } from '../auth/auth.types.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LOW_RATING, type FeedbackPage, type FeedbackView, type HandleFeedback, type ListFeedback, type NewFeedback } from './feedback.schemas.js';

const select = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  handledAt: true,
  handledNote: true,
  handledBy: { select: { name: true } },
  order: {
    select: {
      id: true,
      location: { select: { name: true, timeZone: true } },
      lines: { select: { brand: { select: { name: true } } }, orderBy: { id: 'asc' } },
    },
  },
} as const satisfies Prisma.OrderFeedbackSelect;

const toView = (f: Prisma.OrderFeedbackGetPayload<{ select: typeof select }>): FeedbackView => ({
  id: f.id,
  rating: f.rating,
  comment: f.comment,
  createdAt: f.createdAt.toISOString(),
  order: {
    id: f.order.id,
    reference: orderReference(f.order.id),
    locationName: f.order.location.name,
    timeZone: f.order.location.timeZone,
    brandNames: [...new Set(f.order.lines.map((l) => l.brand.name))],
  },
  handled: f.handledAt && { at: f.handledAt.toISOString(), by: f.handledBy?.name ?? '', note: f.handledNote },
});

/** Ratings of finished orders: customers send them, admins and the kitchen's managers follow up (ADR 0013). */
@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async send(tenantSlug: string, orderId: string, { rating, comment }: NewFeedback): Promise<void> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, channel: 'online', tenant: { slug: tenantSlug } },
      select: { tenantId: true, status: true },
    });
    if (!order) throw ApiError.notFound('Order');
    const { tenantId } = order;
    const find = () => this.prisma.orderFeedback.findUnique({ where: { tenantId_orderId: { tenantId, orderId } }, select: { rating: true, comment: true } });
    let sent = await find();
    if (!sent) {
      if (order.status !== 'completed') throw ApiError.conflict('You can rate an order once you have it.');
      try {
        await this.prisma.orderFeedback.create({ data: { tenantId, orderId, rating, comment, createdAt: this.clock.now() } });
        return;
      } catch (error) {
        // Sent twice at once: the other request was first.
        sent = prismaErrorCode(error) === 'P2002' ? await find() : null;
        if (!sent) throw error;
      }
    }
    if (sent.rating !== rating || sent.comment !== comment) throw ApiError.conflict('This order has already been rated.');
  }

  async list(auth: AuthContext, { view, cursor, limit }: ListFeedback): Promise<FeedbackPage> {
    const mine = { tenantId: auth.tenantId, order: ownOrders(auth) };
    const attention = { ...mine, handledAt: null, rating: { lte: LOW_RATING } };
    const [rows, all, waiting] = await Promise.all([
      this.prisma.orderFeedback.findMany({
        where: { ...(view === 'attention' ? attention : mine), ...(cursor && { id: { lt: cursor } }) },
        orderBy: { id: 'desc' }, // ids are made in order of time
        take: limit + 1,
        select,
      }),
      this.prisma.orderFeedback.aggregate({ where: mine, _count: true, _avg: { rating: true } }),
      this.prisma.orderFeedback.count({ where: attention }),
    ]);
    const page = rows.slice(0, limit);
    return {
      summary: { count: all._count, average: all._avg.rating, attention: waiting },
      feedback: page.map(toView),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async handle(auth: AuthContext, id: string, { note }: HandleFeedback): Promise<FeedbackView> {
    const { tenantId, userId } = auth;
    const mine = { tenantId, id, order: ownOrders(auth) };
    return this.prisma.$transaction(async (tx) => {
      // Only the first one counts, so a colleague's note is never overwritten.
      const { count } = await tx.orderFeedback.updateMany({
        where: { ...mine, handledAt: null },
        data: { handledAt: this.clock.now(), handledByUserId: userId, handledNote: note },
      });
      const row = await tx.orderFeedback.findFirst({ where: mine, select });
      if (!row) throw ApiError.notFound('Feedback');
      if (count === 0) throw ApiError.conflict(`${row.handledBy?.name ?? 'Someone'} has already dealt with this.`);
      // The note itself stays out of the audit log: it may say something about a person.
      await this.audit.record(
        { tenantId, actorUserId: userId, action: 'feedback.handled', entityType: 'order_feedback', entityId: id, changes: { noteAdded: note !== '' } },
        tx,
      );
      return toView(row);
    });
  }
}
