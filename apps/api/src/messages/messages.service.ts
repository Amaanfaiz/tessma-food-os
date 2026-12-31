import { Injectable } from '@nestjs/common';
import { ownOrders, type AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { lockOrder } from '../orders/order-status.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MessageView, NewMessage, StaffMessageView } from './messages.schemas.js';
import { addMessage, messagesSelect, openMessages, toMessage } from './order-messages.js';

/** The customer's and the admin's side of the messages with a driver. The driver's side is in DriverService. */
@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Whoever holds the order's (unguessable) id, while a driver has the order. */
  async send(tenantSlug: string, orderId: string, message: NewMessage): Promise<MessageView[]> {
    const found = await this.prisma.order.findFirst({ where: { id: orderId, channel: 'online', tenant: { slug: tenantSlug } }, select: { tenantId: true } });
    if (!found) throw ApiError.notFound('Order');
    const { tenantId } = found;
    return this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, tenantId, orderId); // it can't be delivered, or change drivers, halfway
      const where = { tenantId_id: { tenantId, id: orderId } };
      const { status, driverId } = await tx.order.findUniqueOrThrow({ where, select: { status: true, driverId: true } });
      if (status !== 'out_for_delivery' || !driverId) throw ApiError.conflict('You can only write while a driver has your order.');
      await addMessage(tx, { tenantId, orderId, driverId, sender: 'customer', createdAt: this.clock.now() }, message);
      const order = await tx.order.findUniqueOrThrow({ where, select: { status: true, driverId: true, messages: messagesSelect } });
      return openMessages(order) ?? [];
    });
  }

  async forStaff(auth: AuthContext, orderId: string): Promise<StaffMessageView[]> {
    const order = await this.prisma.order.findFirst({
      where: { ...ownOrders(auth), id: orderId },
      select: { messages: { ...messagesSelect, select: { ...messagesSelect.select, driver: { select: { name: true } } } } },
    });
    if (!order) throw ApiError.notFound('Order');
    return order.messages.map((m) => ({ ...toMessage(m), driverName: m.driver.name }));
  }
}
