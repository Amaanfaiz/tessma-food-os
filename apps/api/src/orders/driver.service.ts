import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ownOrders, type AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import { arrival } from '../delivery/delivery-times.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { OrderStatus } from '../generated/prisma/enums.js';
import type { NewMessage } from '../messages/messages.schemas.js';
import { addMessage, messagesSelect, toMessage } from '../messages/order-messages.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DriverBoard, ReturnOrder } from './driver.schemas.js';
import { lockOrder, setStatus } from './order-status.js';

/** How long a driver still sees that an order they had was cancelled. */
export const SHOW_CANCELLED_MINUTES = 60;

const select = {
  id: true,
  collectionAt: true,
  deliverFrom: true,
  deliverUntil: true,
  deliveryPostcode: true,
  location: { select: { name: true, timeZone: true } },
  lines: { select: { productName: true, modifiers: true, quantity: true }, orderBy: { id: 'asc' } },
} as const satisfies Prisma.OrderSelect;

const toDelivery = (o: Prisma.OrderGetPayload<{ select: typeof select }>) => {
  const ready = o.collectionAt.toISOString();
  return {
    id: o.id,
    reference: orderReference(o.id),
    locationName: o.location.name,
    timeZone: o.location.timeZone,
    arrival: arrival(o) ?? { from: ready, until: ready },
    itemCount: o.lines.reduce((n, l) => n + l.quantity, 0),
  };
};

/**
 * What a driver sees and does (ADR 0020). They choose from the cooked deliveries of their own kitchens.
 * Customer details come with taking an order, and go when it is delivered or brought back.
 */
@Injectable()
export class DriverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async board(auth: AuthContext): Promise<DriverBoard> {
    const { tenantId, userId: driverId } = auth;
    const now = this.clock.now();
    const orderBy = [{ deliverFrom: 'asc' }, { id: 'asc' }] satisfies Prisma.OrderOrderByWithRelationInput[];
    const [mine, waiting, cancelled] = await Promise.all([
      // Not limited to their kitchens: someone moved to another kitchen still has to finish this one.
      this.prisma.order.findMany({
        where: { tenantId, driverId, status: 'out_for_delivery' },
        select: { ...select, customerName: true, customerPhone: true, deliveryLine1: true, deliveryLine2: true, deliveryCity: true, deliveryNote: true, messages: { ...messagesSelect, where: { driverId } } },
        orderBy,
      }),
      this.prisma.order.findMany({ where: { ...ownOrders(auth), fulfilment: 'delivery', status: 'ready' }, select, orderBy }),
      this.prisma.orderStatusEvent.findMany({
        where: {
          tenantId,
          toStatus: 'cancelled',
          createdAt: { gte: new Date(now.getTime() - SHOW_CANCELLED_MINUTES * 60_000) },
          order: { driverId },
        },
        orderBy: { id: 'desc' },
        select: { orderId: true },
      }),
    ]);
    return {
      now: now.toISOString(),
      mine: mine.map((o) => ({
        ...toDelivery(o),
        customerName: o.customerName ?? '',
        customerPhone: o.customerPhone ?? '',
        note: o.deliveryNote,
        address: { line1: o.deliveryLine1 ?? '', line2: o.deliveryLine2, city: o.deliveryCity ?? '', postcode: o.deliveryPostcode ?? '' },
        lines: o.lines.map((l) => ({ name: l.productName, options: (l.modifiers as { name: string }[]).map((m) => m.name), quantity: l.quantity })),
        messages: o.messages.map(toMessage),
      })),
      waiting: waiting.map((o) => ({ ...toDelivery(o), area: (o.deliveryPostcode ?? '').split(' ')[0] })),
      cancelled: cancelled.map(({ orderId }) => ({ id: orderId, reference: orderReference(orderId) })),
    };
  }

  /** The first driver gets it; for everyone after that it is a 409. */
  take(auth: AuthContext, orderId: string): Promise<DriverBoard> {
    return this.change(auth, orderId, async (tx, { status, driverId }) => {
      if (status === 'out_for_delivery' && driverId === auth.userId) return;
      if (status !== 'ready') throw ApiError.conflict(this.whyNot(status, driverId));
      await setStatus(tx, auth, orderId, 'ready', 'out_for_delivery', { driverId: auth.userId, deliveryProblem: null });
      await this.record(tx, auth, orderId, 'order.out_for_delivery');
    });
  }

  delivered(auth: AuthContext, orderId: string): Promise<DriverBoard> {
    return this.change(auth, orderId, async (tx, { status, driverId }) => {
      if (driverId !== auth.userId) throw ApiError.conflict('You don’t have this order any more.');
      if (status === 'completed') return;
      if (status !== 'out_for_delivery') throw ApiError.conflict(this.whyNot(status, driverId));
      await setStatus(tx, auth, orderId, 'out_for_delivery', 'completed');
      await this.record(tx, auth, orderId, 'order.completed');
    });
  }

  /** Back to the kitchen, which decides: send it again, or cancel and refund. */
  giveBack(auth: AuthContext, orderId: string, { reason }: ReturnOrder): Promise<DriverBoard> {
    return this.change(auth, orderId, async (tx, { status, driverId }) => {
      if (status === 'ready') return; // already back
      if (driverId !== auth.userId || status !== 'out_for_delivery') throw ApiError.conflict(this.whyNot(status, driverId));
      await setStatus(tx, auth, orderId, 'out_for_delivery', 'ready', { driverId: null, deliveryProblem: reason === 'mistake' ? null : reason });
      await this.record(tx, auth, orderId, 'order.brought_back', { reason });
    });
  }

  /** To the customer, while this driver has the order (ADR 0025). The activity log says that they wrote, not what. */
  write(auth: AuthContext, orderId: string, message: NewMessage): Promise<DriverBoard> {
    return this.change(auth, orderId, async (tx, { status, driverId }) => {
      if (driverId !== auth.userId) throw ApiError.conflict('You don’t have this order any more.');
      if (status !== 'out_for_delivery') throw ApiError.conflict(this.whyNot(status, driverId));
      const added = await addMessage(tx, { tenantId: auth.tenantId, orderId, driverId, sender: 'driver', createdAt: this.clock.now() }, message);
      if (added) await this.record(tx, auth, orderId, 'order.message_sent');
    });
  }

  private whyNot(status: OrderStatus, driverId: string | null): string {
    if (status === 'cancelled') return 'This order was cancelled.';
    if (status === 'completed') return 'This order has been delivered.';
    if (status === 'out_for_delivery') return driverId ? 'Another driver has this order.' : 'The kitchen already sent this order out.';
    return 'The order isn’t ready yet.';
  }

  private async change(
    auth: AuthContext,
    orderId: string,
    work: (tx: Prisma.TransactionClient, order: { status: OrderStatus; driverId: string | null }) => Promise<void>,
  ): Promise<DriverBoard> {
    const { tenantId, userId: driverId } = auth;
    await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, tenantId, orderId);
      const order = await tx.order.findFirst({
        where: { tenantId, id: orderId, fulfilment: 'delivery', OR: [{ driverId }, ownOrders(auth)] },
        select: { status: true, driverId: true },
      });
      if (!order) throw ApiError.notFound('Order');
      await work(tx, order);
    });
    return this.board(auth);
  }

  private record(tx: Prisma.TransactionClient, auth: AuthContext, orderId: string, action: string, changes?: Prisma.InputJsonObject) {
    return this.audit.record({ tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType: 'order', entityId: orderId, changes }, tx);
  }
}
