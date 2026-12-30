import { createHash } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { CollectionService } from '../collection/collection.service.js';
import { orderReference } from '../common/order-reference.js';
import { Clock } from '../common/clock.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { arrival, arrivalAfter } from '../delivery/delivery-times.js';
import { DiscountsService } from '../discounts/discounts.service.js';
import { LoyaltyService } from '../loyalty/loyalty.service.js';
import type { KitchenMessageView, MessageView } from '../messages/messages.schemas.js';
import { kitchenMessagesSelect, messagesSelect, openMessages, toKitchenMessage } from '../messages/order-messages.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CancelReason, OrderStatus } from '../generated/prisma/enums.js';
import { autoAccept, type OrderStep, stepTimes } from '../orders/order-status.js';
import { ORDER_VIEWS } from '../orders/orders.schemas.js';
import { PaymentProvider, type ChargeResult } from '../payments/payment-provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BasketService } from '../storefront/basket.service.js';
import { toOrderLines } from '../storefront/order-lines.js';
import type { CheckoutRequest } from './checkout.schemas.js';

/** What a customer sees of their order. Deliberately no name, phone, full address, notes or allergies: the link may be shared. */
export interface CustomerOrder {
  id: string;
  /** Short code to say at the counter. */
  reference: string;
  status: OrderStatus;
  /** When each step was reached, by the server's clock (ADR 0034). Never who did it. */
  steps: OrderStep[];
  /** When it should be ready, or arrive: what was promised. null = it is, or it never will be. `late`: that time has passed. */
  expected: { from: string; until: string; late: boolean } | null;
  /** The kitchen cancelled it (ADR 0017). `refunded: false` = the money is still on its way. */
  cancellation: { reason: CancelReason; refunded: boolean } | null;
  location: { slug: string; name: string; addressLine1: string; city: string; postcode: string; timeZone: string };
  collectionAt: string;
  /** null = collected. */
  delivery: { postcode: string; from: string; until: string; feePence: number } | null;
  lines: { name: string; brandName: string; options: string[]; quantity: number; lineTotalPence: number }[];
  /** Before the discount. */
  subtotalPence: number;
  discount: { code: string; amountPence: number } | null;
  /** Loyalty offer and points together. Not which: the link may be shared, and one of them is a birthday. */
  rewardsPence: number;
  /** Theirs once they have the order. 0 for a guest. */
  pointsEarned: number;
  totalPence: number;
  vatPence: number;
  /** Already rated (ADR 0013). Not what it said: the link may be shared. */
  feedbackSent: boolean;
  /** With the driver, only while they have the order (ADR 0025). null = nobody to write to. */
  driverMessages: MessageView[] | null;
  /** From the kitchen, until the order is finished: the link may be shared (ADR 0033). */
  kitchenMessages: KitchenMessageView[];
}

const orderSelect = {
  id: true,
  status: true,
  cancelReason: true,
  payment: { select: { refundedAt: true } },
  collectionAt: true,
  deliverFrom: true,
  deliverUntil: true,
  deliveryPostcode: true,
  deliveryFeePence: true,
  subtotalPence: true,
  discountCode: true,
  discountPence: true,
  offerPence: true,
  pointsPence: true,
  pointsEarned: true,
  totalPence: true,
  vatPence: true,
  events: { orderBy: { id: 'asc' }, select: { fromStatus: true, toStatus: true, createdAt: true } },
  feedback: { select: { id: true } },
  driverId: true,
  messages: messagesSelect,
  kitchenMessages: kitchenMessagesSelect,
  location: { select: { slug: true, name: true, addressLine1: true, city: true, postcode: true, timeZone: true } },
  lines: {
    orderBy: { id: 'asc' },
    select: { productName: true, quantity: true, lineTotalPence: true, modifiers: true, brand: { select: { name: true } } },
  },
} as const satisfies Prisma.OrderSelect;

const existingSelect = { id: true, status: true, cancelReason: true, requestHash: true, totalPence: true } as const;
type Existing = { id: string; status: OrderStatus; cancelReason: CancelReason | null; requestHash: string; totalPence: number };

/**
 * Turns a basket into a paid order (ADR 0005). Safe to repeat: one idempotency key gives at most
 * one order and one charge, whatever fails in between.
 *   1. in one transaction: re-price, check the slot, store the order as `pending_payment`;
 *   2. charge, using the order id as the provider's idempotency key;
 *   3. `placed` if paid, `cancelled` if declined.
 * If we stop between 1 and 3, the same request sent again carries on from where it was.
 */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly baskets: BasketService,
    private readonly collection: CollectionService,
    private readonly payments: PaymentProvider,
    private readonly discounts: DiscountsService,
    private readonly loyalty: LoyaltyService,
  ) {}

  async checkout(tenantSlug: string, locationSlug: string, request: CheckoutRequest, customerId: string | null): Promise<CustomerOrder> {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true } });
    if (!tenant) throw ApiError.notFound('Kitchen');
    const tenantId = tenant.id;
    const requestHash = hashRequest(locationSlug, request);

    const order =
      (await this.findByKey(tenantId, request.idempotencyKey)) ??
      (await this.createPending(tenantId, tenantSlug, locationSlug, request, requestHash, customerId));

    if (order.status === 'pending_payment') {
      if (order.requestHash !== requestHash) {
        throw ApiError.conflict('An earlier attempt with different details hasn’t finished. Check your order and try again.');
      }
      await this.pay(tenantId, order, request.paymentToken);
    } else if (isUnpaid(order)) {
      throw paymentFailed();
    } else if (order.requestHash !== requestHash) {
      // The customer never saw the first answer and has changed the basket since: tell them, don't guess.
      throw new ApiError(HttpStatus.CONFLICT, 'already_ordered', 'Your earlier order did go through. Check it before ordering again.', [
        { path: 'orderId', message: order.id },
      ]);
    }
    return this.getOrder(tenantSlug, order.id);
  }

  /** Public: anyone holding the (unguessable) order id, in the right shop. */
  async getOrder(tenantSlug: string, orderId: string): Promise<CustomerOrder> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, channel: 'online', tenant: { slug: tenantSlug } }, select: orderSelect });
    if (!order) throw ApiError.notFound('Order');
    const times = arrival(order);
    const ready = order.collectionAt.toISOString();
    const { from, until } = times ?? { from: ready, until: ready };
    const coming: OrderStatus[] = ['placed', 'accepted', 'preparing', ...(times ? (['ready', 'out_for_delivery'] as const) : [])];
    return {
      id: order.id,
      reference: orderReference(order.id),
      status: order.status,
      steps: stepTimes(order.events),
      expected: coming.includes(order.status) ? { from, until, late: this.clock.now() > new Date(until) } : null,
      cancellation: order.cancelReason && { reason: order.cancelReason, refunded: order.payment?.refundedAt != null },
      location: order.location,
      collectionAt: order.collectionAt.toISOString(),
      delivery: times && { postcode: order.deliveryPostcode ?? '', ...times, feePence: order.deliveryFeePence },
      lines: order.lines.map((l) => ({
        name: l.productName,
        brandName: l.brand.name,
        options: (l.modifiers as { name: string }[]).map((m) => m.name),
        quantity: l.quantity,
        lineTotalPence: l.lineTotalPence,
      })),
      subtotalPence: order.subtotalPence,
      discount: order.discountCode === null ? null : { code: order.discountCode, amountPence: order.discountPence },
      rewardsPence: order.offerPence + order.pointsPence,
      pointsEarned: order.pointsEarned,
      totalPence: order.totalPence,
      vatPence: order.vatPence,
      feedbackSent: order.feedback !== null,
      driverMessages: openMessages(order),
      kitchenMessages: (ORDER_VIEWS.open as readonly OrderStatus[]).includes(order.status) ? order.kitchenMessages.map(toKitchenMessage) : [],
    };
  }

  private findByKey(tenantId: string, idempotencyKey: string, db: Prisma.TransactionClient = this.prisma): Promise<Existing | null> {
    return db.order.findUnique({
      where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
      select: existingSelect,
    });
  }

  private async createPending(
    tenantId: string,
    tenantSlug: string,
    locationSlug: string,
    request: CheckoutRequest,
    requestHash: string,
    customerId: string | null,
  ): Promise<Existing> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (request.discountCode || customerId) {
          if (request.discountCode) await this.discounts.lock(tx, tenantId, request.discountCode);
          if (customerId) await this.loyalty.lock(tx, tenantId, customerId);
          // The same checkout may have finished while we waited, and used the code or the points: join it.
          const twin = await this.findByKey(tenantId, request.idempotencyKey, tx);
          if (twin) return twin;
        }
        const quote = await this.baskets.quote(tenantSlug, locationSlug, request, customerId, tx);
        const { locationId, basket, discountId, deliveryVatRateBps } = quote;
        if (basket.delivery?.problem) throw new ApiError(HttpStatus.CONFLICT, 'delivery_unavailable', basket.delivery.problem);
        // Also when a code stopped or started working since the customer saw the total.
        if (!basket.canCheckout || basket.totalPence !== request.expectedTotalPence) {
          throw new ApiError(HttpStatus.CONFLICT, 'basket_changed', 'Something in your basket has changed. Check it before ordering.');
        }
        const collectionAt = new Date(request.collectionAt);
        // One order at a time per kitchen from here, so the count below can't be out of date.
        await this.collection.lock(tx, tenantId, locationId);
        // The same checkout may have finished while we waited. It has its place already: join it.
        const twin = await this.findByKey(tenantId, request.idempotencyKey, tx);
        if (twin) return twin;
        if ((await this.collection.getOnlineOrders(tenantId, locationId, tx)).ordersOff) {
          throw new ApiError(HttpStatus.CONFLICT, 'orders_off', 'This kitchen isn’t taking online orders right now. You haven’t been charged.');
        }
        if (!(await this.collection.isFree(tx, tenantId, locationId, collectionAt))) {
          throw new ApiError(HttpStatus.CONFLICT, 'slot_unavailable', 'That time is no longer available. Choose another.');
        }

        const order = await tx.order.create({
          data: {
            tenantId,
            locationId,
            customerName: request.customer.name,
            customerPhone: request.customer.phone,
            allergies: request.allergies,
            cutlerySets: request.cutlerySets,
            napkins: request.napkins,
            collectionAt,
            ...(request.delivery &&
              basket.delivery && {
                fulfilment: 'delivery' as const,
                ...arrivalAfter(collectionAt, basket.delivery),
                deliveryLine1: request.delivery.line1,
                deliveryLine2: request.delivery.line2 || null,
                deliveryCity: request.delivery.city,
                deliveryPostcode: request.delivery.postcode,
                deliveryNote: request.delivery.driverNote || null,
                deliveryFeePence: basket.delivery.feePence,
                deliveryVatRateBps,
              }),
            subtotalPence: basket.subtotalPence,
            vatPence: basket.vatPence,
            discountId,
            discountCode: discountId && basket.discount ? basket.discount.code : null,
            discountPence: basket.discountPence,
            offerKind: basket.offer?.kind,
            offerPence: basket.offer?.amountPence,
            pointsUsed: basket.points?.used,
            pointsPence: basket.points?.amountPence,
            pointsEarned: customerId ? basket.pointsToEarn : 0,
            totalPence: basket.totalPence,
            idempotencyKey: request.idempotencyKey,
            requestHash,
            customerId,
          },
          select: existingSelect,
        });
        await tx.orderLine.createMany({ data: toOrderLines(tenantId, order.id, quote, request.lines) });
        await tx.orderStatusEvent.create({ data: { tenantId, orderId: order.id, toStatus: 'pending_payment' } });
        await tx.payment.create({
          data: { tenantId, orderId: order.id, provider: this.payments.name, amountPence: order.totalPence },
        });
        return order;
      });
    } catch (error) {
      // The same checkout arrived twice at once: the other request created the order. Join it.
      const existing = prismaErrorCode(error) === 'P2002' ? await this.findByKey(tenantId, request.idempotencyKey) : null;
      if (existing) return existing;
      throw error;
    }
  }

  private async pay(tenantId: string, order: Existing, paymentToken: string): Promise<void> {
    let result: ChargeResult;
    try {
      result = await this.payments.charge({ idempotencyKey: order.id, amountPence: order.totalPence, paymentToken });
    } catch (error) {
      // Unknown outcome: leave the order pending, so a retry asks the provider again with the same key.
      this.logger.error(`Payment provider failed for order ${order.id}`, error instanceof Error ? error.stack : undefined);
      throw new ApiError(HttpStatus.BAD_GATEWAY, 'payment_unavailable', 'We couldn’t reach the payment service. Try again.');
    }

    const paid = result.status === 'succeeded';
    const toStatus = paid ? 'placed' : 'cancelled';
    await this.prisma.$transaction(async (tx) => {
      // Only the first request to get here changes anything; a parallel retry finds nothing to update.
      const { count } = await tx.order.updateMany({
        where: { tenantId, id: order.id, status: 'pending_payment' },
        data: { status: toStatus },
      });
      if (count === 0) return;
      await tx.payment.update({
        where: { tenantId_orderId: { tenantId, orderId: order.id } },
        data: { status: result.status, providerReference: result.reference },
      });
      await tx.orderStatusEvent.create({
        data: { tenantId, orderId: order.id, fromStatus: 'pending_payment', toStatus, note: paid ? 'Payment succeeded' : 'Payment failed' },
      });
      if (paid) await autoAccept(tx, tenantId, order.id);
    });
    const now = await this.prisma.order.findFirstOrThrow({ where: { tenantId, id: order.id }, select: { status: true, cancelReason: true } });
    if (isUnpaid(now)) throw paymentFailed();
  }
}

/** Declined. An order the kitchen cancelled later has a reason: that one was paid, and its page tells the customer. */
const isUnpaid = ({ status, cancelReason }: Pick<Existing, 'status' | 'cancelReason'>) => status === 'cancelled' && cancelReason === null;

const paymentFailed = () =>
  new ApiError(HttpStatus.PAYMENT_REQUIRED, 'payment_failed', 'The payment didn’t go through. You haven’t been charged and nothing was ordered.');

/** What was ordered, by whom and for when. Not the payment token: a retry may pay differently. */
function hashRequest(locationSlug: string, { lines, discountCode, usePoints, delivery, allergies, cutlerySets, napkins, customer, collectionAt, expectedTotalPence }: CheckoutRequest): string {
  const ordered = lines.map(({ productId, optionIds, quantity, note }) => [productId, optionIds, quantity, ...(note ? [note] : [])]);
  const content = [locationSlug, ordered, customer.name, customer.phone, collectionAt, expectedTotalPence, ...(discountCode ? [discountCode] : []), ...(usePoints ? [{ usePoints }] : []), ...(delivery ? [{ delivery }] : []), ...(allergies ? [{ allergies }] : []), ...(cutlerySets || napkins ? [{ cutlerySets, napkins }] : [])];
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}
