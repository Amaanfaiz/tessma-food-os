import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ownOrders, type AuthContext } from '../auth/auth.types.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { answerBy } from '../attention/order-attention.js';
import { CollectionService } from '../collection/collection.service.js';
import { ordersOffNow, ordersOffSelect } from '../collection/orders-off.js';
import { orderReference } from '../common/order-reference.js';
import { arrival } from '../delivery/delivery-times.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { OrderChannel, OrderStatus, PaymentStatus, PrepStatus } from '../generated/prisma/enums.js';
import { MAX_KITCHEN_MESSAGES, type NewMessage } from '../messages/messages.schemas.js';
import { kitchenMessagesSelect, toKitchenMessage } from '../messages/order-messages.js';
import { OrderPaymentsService } from '../payments/order-payments.service.js';
import { SIMULATED } from '../payments/payment-provider.js';
import { paymentMethod, tillProvider } from '../payments/till-payment.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { canAskToCancel, placedBy, type OrderVisitor } from './order-owner.js';
import { lockOrder, PROGRESS, setStatus, type Actor } from './order-status.js';
import { ORDER_VIEWS, type Accept, type AskToCancel, type Cancel, type Delay, type KitchenBoard, type KitchenOrder, type ListOrders, type OrderDetail, type OrderSummary, type Pay, type PrepChange, type Undo } from './orders.schemas.js';

const lineSelect = {
  id: true,
  productName: true,
  quantity: true,
  note: true,
  modifiers: true,
  prepStatus: true,
  unitPricePence: true,
  lineTotalPence: true,
  brand: { select: { name: true } },
  station: { select: { id: true, name: true, isActive: true } },
} as const satisfies Prisma.OrderLineSelect;
const originSelect = { channel: true, tableLabel: true, tableBillId: true, payment: { select: { status: true } } } as const satisfies Prisma.OrderSelect;
const toOrigin = ({ channel, tableLabel, tableBillId, payment }: { channel: OrderChannel; tableLabel: string | null; tableBillId: string | null; payment: { status: PaymentStatus } | null }) => ({
  channel,
  tableLabel,
  // Guests at a table get their food first and pay for all of it at the end (ADR 0028).
  unpaid: channel !== 'online' && tableBillId === null && payment?.status === 'pending',
});
const kitchenSelect = {
  ...originSelect,
  id: true,
  status: true,
  createdAt: true,
  collectionAt: true,
  promisedAt: true,
  location: { select: { collectionLeadMinutes: true } },
  fulfilment: true,
  allergies: true,
  cutlerySets: true,
  napkins: true,
  driver: { select: { name: true } },
  deliveryProblem: true,
  kitchenMessages: kitchenMessagesSelect,
  cancelRequest: { select: { reason: true, createdAt: true, declinedAt: true } },
  lines: { select: lineSelect, orderBy: { id: 'asc' } },
} as const satisfies Prisma.OrderSelect;

const toLine = (l: Prisma.OrderLineGetPayload<{ select: typeof lineSelect }>) => ({
  id: l.id,
  name: l.productName,
  brandName: l.brand.name,
  options: (l.modifiers as { name: string }[]).map((m) => m.name),
  quantity: l.quantity,
  note: l.note,
  stationId: l.station?.isActive ? l.station.id : null,
  prepStatus: l.prepStatus,
});
const toKitchenOrder = (o: Prisma.OrderGetPayload<{ select: typeof kitchenSelect }>): KitchenOrder => ({
  ...toOrigin(o),
  id: o.id,
  reference: orderReference(o.id),
  status: o.status,
  collectionAt: o.collectionAt.toISOString(),
  promisedAt: (o.promisedAt ?? o.collectionAt).toISOString(),
  answerBy: o.status === 'placed' ? answerBy({ ...o, leadMinutes: o.location.collectionLeadMinutes }).toISOString() : null,
  isDelivery: o.fulfilment === 'delivery',
  allergies: o.allergies,
  cutlerySets: o.cutlerySets,
  napkins: o.napkins,
  driverName: o.driver?.name ?? null,
  deliveryProblem: o.deliveryProblem,
  messages: o.kitchenMessages.map(toKitchenMessage),
  cancelRequest: o.cancelRequest && { reason: o.cancelRequest.reason, at: o.cancelRequest.createdAt.toISOString(), declined: o.cancelRequest.declinedAt !== null },
  lines: o.lines.map(toLine),
});

const PREP: PrepStatus[] = ['waiting', 'preparing', 'ready'];

/** A handed-over order can come back for this long. Later it is history, not a wrong tap. */
export const UNDO_COLLECTED_MINUTES = 15;
/** How long the kitchen screen says that an order was cancelled. */
export const SHOW_CANCELLED_MINUTES = 10;

/**
 * Staff view of orders and the kitchen's steps (ADR 0006):
 *   placed → accepted (whole order) → preparing (first dish started) → ready (last dish ready) → completed.
 *   A delivery goes from ready to out_for_delivery first (ADR 0019).
 * Every step locks the order row first, so stations working at the same time can't miss each other.
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    private readonly orderPayments: OrderPaymentsService,
    private readonly collection: CollectionService,
  ) {}

  async list(auth: AuthContext, { view, locationId, cursor, limit }: ListOrders): Promise<{ orders: OrderSummary[]; nextCursor: string | null }> {
    const { tenantId } = auth;
    const rows = await this.prisma.order.findMany({
      where: { ...ownOrders(auth), status: { in: [...ORDER_VIEWS[view]] }, AND: locationId ? { locationId } : {} },
      // Open: what is due first. The rest: newest first.
      orderBy: view === 'open' ? [{ collectionAt: 'asc' }, { id: 'asc' }] : [{ id: 'desc' }],
      ...(cursor ? { cursor: { tenantId_id: { tenantId, id: cursor } }, skip: 1 } : {}),
      take: limit + 1,
      select: {
        ...originSelect,
        id: true,
        status: true,
        customerName: true,
        totalPence: true,
        collectionAt: true,
        deliverFrom: true,
        deliverUntil: true,
        createdAt: true,
        location: { select: { name: true, timeZone: true } },
        lines: { select: { quantity: true, brand: { select: { name: true } } }, orderBy: { id: 'asc' } },
      },
    });
    const page = rows.slice(0, limit);
    return {
      orders: page.map((o) => ({
        ...toOrigin(o),
        id: o.id,
        reference: orderReference(o.id),
        status: o.status,
        locationName: o.location.name,
        timeZone: o.location.timeZone,
        customerName: o.customerName,
        brandNames: [...new Set(o.lines.map((l) => l.brand.name))],
        itemCount: o.lines.reduce((n, l) => n + l.quantity, 0),
        totalPence: o.totalPence,
        collectionAt: o.collectionAt.toISOString(),
        delivery: arrival(o),
        createdAt: o.createdAt.toISOString(),
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async detail(auth: AuthContext, orderId: string): Promise<OrderDetail> {
    const o = await this.prisma.order.findFirst({
      where: { ...ownOrders(auth), id: orderId },
      select: {
        ...kitchenSelect,
        customerName: true,
        customerPhone: true,
        deliverFrom: true,
        deliverUntil: true,
        deliveryLine1: true,
        deliveryLine2: true,
        deliveryCity: true,
        deliveryPostcode: true,
        deliveryNote: true,
        deliveryFeePence: true,
        subtotalPence: true,
        discountCode: true,
        discountPence: true,
        offerPence: true,
        pointsPence: true,
        totalPence: true,
        vatPence: true,
        createdAt: true,
        location: { select: { collectionLeadMinutes: true, name: true, timeZone: true } },
        cancelReason: true,
        locationId: true,
        bill: { select: { tableId: true, closedAt: true } },
        payment: { select: { status: true, refundedAt: true, provider: true } },
        events: { select: { fromStatus: true, toStatus: true, createdAt: true, actor: { select: { name: true } } }, orderBy: { id: 'asc' } },
      },
    });
    if (!o) throw ApiError.notFound('Order');
    const times = arrival(o);
    return {
      ...toKitchenOrder(o),
      locationName: o.location.name,
      timeZone: o.location.timeZone,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      delivery: times && {
        ...times,
        line1: o.deliveryLine1 ?? '',
        line2: o.deliveryLine2,
        city: o.deliveryCity ?? '',
        postcode: o.deliveryPostcode ?? '',
        note: o.deliveryNote,
        feePence: o.deliveryFeePence,
      },
      subtotalPence: o.subtotalPence,
      discount: o.discountCode === null ? null : { code: o.discountCode, amountPence: o.discountPence },
      rewardsPence: o.offerPence + o.pointsPence,
      totalPence: o.totalPence,
      vatPence: o.vatPence,
      createdAt: o.createdAt.toISOString(),
      openTable: o.bill && !o.bill.closedAt ? { locationId: o.locationId, tableId: o.bill.tableId } : null,
      paymentStatus: o.payment?.status ?? null,
      paymentMethod: o.payment && paymentMethod(o.payment.provider),
      paymentSimulated: o.payment?.provider === SIMULATED,
      cancellation: o.cancelReason && { reason: o.cancelReason, refunded: o.payment?.refundedAt != null, heldOnly: o.payment?.status === 'authorized' },
      lines: o.lines.map((l) => ({
        ...toLine(l),
        stationName: l.station?.name ?? null,
        unitPricePence: l.unitPricePence,
        lineTotalPence: l.lineTotalPence,
      })),
      history: o.events.map((e) => ({
        status: e.toStatus,
        at: e.createdAt.toISOString(),
        by: e.actor?.name ?? null,
        undone: e.fromStatus !== null && PROGRESS.includes(e.toStatus) && PROGRESS.indexOf(e.toStatus) < PROGRESS.indexOf(e.fromStatus),
      })),
    };
  }

  /** Everything a kitchen screen needs in one call, so it can ask again and again (AC-06). */
  async board(tenantId: string, locationId: string): Promise<KitchenBoard> {
    const location = await this.prisma.location.findFirst({
      where: { tenantId, id: locationId },
      select: {
        id: true,
        name: true,
        timeZone: true,
        autoAccept: true,
        ...ordersOffSelect,
        stations: { where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } },
      },
    });
    if (!location) throw ApiError.notFound('Location');
    const orders = await this.prisma.order.findMany({
      where: { tenantId, locationId, status: { in: [...ORDER_VIEWS.open] } },
      orderBy: [{ collectionAt: 'asc' }, { id: 'asc' }],
      select: kitchenSelect,
    });
    const now = this.clock.now();
    const cancelled = await this.prisma.orderStatusEvent.findMany({
      where: {
        tenantId,
        toStatus: 'cancelled',
        fromStatus: { in: ['accepted', 'preparing', 'ready'] }, // nobody had started on a new one
        createdAt: { gte: new Date(now.getTime() - SHOW_CANCELLED_MINUTES * 60_000) },
        order: { locationId },
      },
      orderBy: { id: 'desc' },
      select: { orderId: true },
    });
    const { stations, ordersOff, ordersOffUntil, ...rest } = location;
    return {
      now: now.toISOString(),
      location: { ...rest, ordersOff: ordersOffNow({ ordersOff, ordersOffUntil }, now), wait: await this.collection.wait(tenantId, locationId) },
      stations,
      orders: orders.map(toKitchenOrder),
      cancelled: cancelled.map(({ orderId }) => ({ id: orderId, reference: orderReference(orderId) })),
    };
  }

  /** Changes who accepts orders from now on. Orders that are already waiting stay with the staff. */
  async setAutoAccept({ tenantId, userId: actorUserId }: AuthContext, locationId: string, on: boolean): Promise<{ autoAccept: boolean }> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.location.updateMany({ where: { tenantId, id: locationId, autoAccept: !on }, data: { autoAccept: on } });
      if (count > 0) {
        await this.audit.record({ tenantId, actorUserId, action: on ? 'location.auto_accept_on' : 'location.auto_accept_off', entityType: 'location', entityId: locationId }, tx);
      } else if ((await tx.location.count({ where: { tenantId, id: locationId } })) === 0) {
        throw ApiError.notFound('Location');
      }
    });
    return { autoAccept: on };
  }

  /** An order with an allergy can't be accepted by one quick tap: someone has to say that they read it (ADR 0021). */
  async accept(auth: AuthContext, orderId: string, { allergiesRead }: Accept): Promise<KitchenOrder> {
    const accepted = await this.change(auth, orderId, async (tx, status) => {
      if (PROGRESS.indexOf(status) >= PROGRESS.indexOf('accepted')) return; // already done
      if (status !== 'placed') throw ApiError.conflict(status === 'cancelled' ? 'This order was cancelled.' : 'Only a new order can be accepted.');
      const { tenantId, userId: actorUserId } = auth;
      const hasAllergy = (await tx.order.count({ where: { tenantId, id: orderId, allergies: { not: null } } })) > 0;
      if (hasAllergy && !allergiesRead) {
        throw new ApiError(HttpStatus.CONFLICT, 'allergies_unread', 'This customer has an allergy. Read it before accepting the order.');
      }
      await setStatus(tx, auth, orderId, 'placed', 'accepted');
      // That it was read, never what it says: the log can't be changed later.
      await this.audit.record(
        { tenantId, actorUserId, action: 'order.accepted', entityType: 'order', entityId: orderId, changes: hasAllergy ? { allergiesRead } : undefined },
        tx,
      );
    });
    this.orderPayments.captureSoon(auth.tenantId, orderId); // the money was only held until now (ADR 0040)
    return accepted;
  }

  /** Tells the customer something on their order's page (ADR 0033). Only an online order has one. */
  messageCustomer(auth: AuthContext, orderId: string, { key, text }: NewMessage): Promise<KitchenOrder> {
    const { tenantId, userId: actorUserId } = auth;
    return this.change(auth, orderId, async (tx, status) => {
      const known = await tx.kitchenMessage.findUnique({ where: { tenantId_orderId_key: { tenantId, orderId, key } }, select: { text: true } });
      if (known?.text === text) return; // a double tap, or a retry
      if (known) throw ApiError.conflict('This message was already sent.');
      const { channel, _count } = await tx.order.findUniqueOrThrow({ where: { tenantId_id: { tenantId, id: orderId } }, select: { channel: true, _count: { select: { kitchenMessages: true } } } });
      if (channel !== 'online') throw ApiError.conflict('This order wasn’t made online, so the customer has no page to read it on.');
      if (!(ORDER_VIEWS.open as readonly OrderStatus[]).includes(status)) throw ApiError.conflict('This order is finished, so the customer won’t see a message any more.');
      if (_count.kitchenMessages >= MAX_KITCHEN_MESSAGES) throw ApiError.conflict('That’s the most messages for one order.');
      await tx.kitchenMessage.create({ data: { tenantId, orderId, actorUserId, key, text, createdAt: this.clock.now() } });
      // That somebody wrote, not what: the log can't be changed later.
      await this.audit.record({ tenantId, actorUserId, action: 'order.kitchen_message_sent', entityType: 'order', entityId: orderId }, tx);
    });
  }

  /** Gives an order another time, or its first one back. Everything that looks at the time follows: the screen, the driver and the customer. */
  delay(auth: AuthContext, orderId: string, { minutes }: Delay): Promise<KitchenOrder> {
    const { tenantId, userId: actorUserId } = auth;
    return this.change(auth, orderId, async (tx, status) => {
      if (!['placed', 'accepted', 'preparing'].includes(status)) throw ApiError.conflict('The kitchen has finished this order, so its time can’t change any more.');
      const where = { tenantId_id: { tenantId, id: orderId } };
      const order = await tx.order.findUniqueOrThrow({ where, select: { collectionAt: true, promisedAt: true, deliverFrom: true, deliverUntil: true } });
      const promised = order.promisedAt ?? order.collectionAt;
      const collectionAt = new Date(promised.getTime() + minutes * 60_000);
      const by = collectionAt.getTime() - order.collectionAt.getTime();
      if (by === 0) return; // a double tap
      if (minutes > 0 && collectionAt <= this.clock.now()) throw ApiError.conflict('That time has already passed. Choose a later one.');
      const move = (at: Date | null) => at && new Date(at.getTime() + by);
      await tx.order.update({
        where,
        data: { collectionAt, promisedAt: minutes > 0 ? promised : null, deliverFrom: move(order.deliverFrom), deliverUntil: move(order.deliverUntil) },
      });
      await this.audit.record({ tenantId, actorUserId, action: 'order.time_changed', entityType: 'order', entityId: orderId, changes: { minutes } }, tx);
    });
  }

  /** It left with someone who isn't using the driver page. Drivers take orders themselves (ADR 0020). */
  sendOut(auth: AuthContext, orderId: string): Promise<KitchenOrder> {
    return this.step(auth, orderId, 'out_for_delivery', (isDelivery) => {
      if (!isDelivery) throw ApiError.conflict('This order will be collected, so it can’t be sent out.');
      return ['ready', 'The order isn’t ready yet.'];
    });
  }

  /** Takes the money for an order that wasn't paid when it was placed (ADR 0022). */
  async pay(auth: AuthContext, orderId: string, { method }: Pay): Promise<OrderDetail> {
    await this.change(auth, orderId, async (tx, status) => {
      const { tenantId, userId: actorUserId } = auth;
      const key = { tenantId_orderId: { tenantId, orderId } };
      const payment = await tx.payment.findUnique({ where: key, select: { status: true, provider: true, amountPence: true, order: { select: { channel: true, tableBillId: true } } } });
      if (!payment || payment.order.channel === 'online') throw ApiError.conflict('This order is paid online.');
      if (payment.order.tableBillId) throw ApiError.conflict('This order is on a table’s bill. Take the money there, for the whole table.');
      if (payment.status === 'succeeded') {
        if (payment.provider === tillProvider(method)) return; // a double tap
        throw ApiError.conflict('This order has already been paid.');
      }
      if (status === 'cancelled') throw ApiError.conflict('This order was cancelled.');
      await tx.payment.update({ where: key, data: { status: 'succeeded', provider: tillProvider(method) } });
      await this.audit.record(
        { tenantId, actorUserId, action: 'order.paid', entityType: 'order', entityId: orderId, changes: { method, amountPence: payment.amountPence } },
        tx,
      );
    });
    return this.detail(auth, orderId);
  }

  /** The customer has it. */
  complete(auth: AuthContext, orderId: string): Promise<KitchenOrder> {
    return this.step(auth, orderId, 'completed', (isDelivery) => (isDelivery ? ['out_for_delivery', 'Send the order out first.'] : ['ready', 'The order isn’t ready yet.']));
  }

  /** A station starts or finishes some of an order's dishes; the order's own status follows. */
  async prep(auth: AuthContext, orderId: string, { lineIds, to }: PrepChange): Promise<KitchenOrder> {
    return this.change(auth, orderId, async (tx, status) => {
      const { tenantId } = auth;
      const lines = await tx.orderLine.findMany({ where: { tenantId, orderId }, select: { id: true, prepStatus: true } });
      const wanted = new Set(lineIds);
      if ([...wanted].some((id) => !lines.some((l) => l.id === id))) throw ApiError.notFound('Dish');
      const behind = lines.filter((l) => wanted.has(l.id) && PREP.indexOf(l.prepStatus) < PREP.indexOf(to));
      if (behind.length === 0) return;
      if (status !== 'accepted' && status !== 'preparing') {
        throw ApiError.conflict(status === 'placed' ? 'Accept the order first.' : status === 'cancelled' ? 'This order was cancelled.' : 'This order can’t be prepared any more.');
      }
      await tx.orderLine.updateMany({ where: { tenantId, orderId, id: { in: behind.map((l) => l.id) } }, data: { prepStatus: to } });
      await this.audit.record(
        {
          tenantId,
          actorUserId: auth.userId,
          action: `order.dishes_${to}`,
          entityType: 'order',
          entityId: orderId,
          changes: { lineIds: behind.map((l) => l.id) },
        },
        tx,
      );
      const changed = new Set(behind.map((l) => l.id));
      const allReady = lines.every((l) => (changed.has(l.id) ? to : l.prepStatus) === 'ready');
      const next = allReady ? 'ready' : 'preparing';
      if (next !== status) await setStatus(tx, auth, orderId, status, next);
    });
  }

  /**
   * Cancels a paid order and gives all the money back (ADR 0017). The kitchen stops first; the refund
   * follows. If that fails the order stays cancelled, and cancelling again only retries the refund.
   */
  async cancel(auth: AuthContext, orderId: string, { reason, moneyReturned }: Cancel): Promise<OrderDetail> {
    const { tenantId, userId: actorUserId } = auth;
    await this.change(auth, orderId, async (tx, status, isDelivery) => {
      if (status === 'cancelled') return; // the first reason stays
      if (status === 'completed') throw ApiError.conflict(`This order has been ${isDelivery ? 'delivered' : 'collected'}, so it can’t be cancelled.`);
      if (status === 'pending_payment') throw ApiError.conflict('This order hasn’t been paid, so there is nothing to cancel.');
      await setStatus(tx, auth, orderId, status, 'cancelled', { cancelReason: reason });
      await this.audit.record({ tenantId, actorUserId, action: 'order.cancelled', entityType: 'order', entityId: orderId, changes: { reason } }, tx);
    });
    await this.refund(auth, orderId, moneyReturned);
    return this.detail(auth, orderId);
  }

  /**
   * The customer changes their mind before the kitchen accepts (ADR 0041). The order is locked first, so when both tap at the same
   * moment one of them wins, and the other one is told. A repeated tap only retries a refund that failed.
   */
  async cancelByCustomer(tenantSlug: string, orderId: string, visitor: OrderVisitor): Promise<void> {
    const customer = await this.byCustomer(tenantSlug, orderId, visitor, async (tx, actor, status) => {
      if (status === 'cancelled') return;
      if (status === 'pending_payment') throw ApiError.conflict('This order hasn’t been paid, so there is nothing to cancel.');
      if (status !== 'placed') throw new ApiError(HttpStatus.CONFLICT, 'already_accepted', 'The kitchen has already accepted your order.');
      await setStatus(tx, actor, orderId, 'placed', 'cancelled', { cancelReason: 'customer_asked' });
    });
    await this.refund(customer, orderId, false);
  }

  /** The kitchen has accepted it, so the customer asks, once. Staff answer by cancelling the order, or with `declineCancel`. */
  async askToCancel(tenantSlug: string, orderId: string, visitor: OrderVisitor, { reason }: AskToCancel): Promise<void> {
    await this.byCustomer(tenantSlug, orderId, visitor, async (tx, { tenantId }, status) => {
      const asked = await tx.cancelRequest.findUnique({ where: { tenantId_orderId: { tenantId, orderId } }, select: { reason: true } });
      if (asked?.reason === reason) return; // a double tap, or a retry
      if (asked) throw ApiError.conflict('You have already asked the kitchen.');
      if (!canAskToCancel(status)) {
        throw ApiError.conflict(status === 'placed' ? 'The kitchen hasn’t accepted your order yet, so you can still cancel it yourself.' : 'This order can’t be cancelled any more.');
      }
      await tx.cancelRequest.create({ data: { tenantId, orderId, reason, createdAt: this.clock.now() } });
    });
  }

  /** The kitchen says no: the food is made. It can still change its mind and cancel the order. */
  declineCancel(auth: AuthContext, orderId: string): Promise<KitchenOrder> {
    const { tenantId, userId: actorUserId } = auth;
    return this.change(auth, orderId, async (tx, status) => {
      if (status === 'cancelled') throw ApiError.conflict('This order was cancelled.');
      const { count } = await tx.cancelRequest.updateMany({ where: { tenantId, orderId, declinedAt: null }, data: { declinedAt: this.clock.now(), declinedById: actorUserId } });
      if (count > 0) await this.audit.record({ tenantId, actorUserId, action: 'order.cancel_request_declined', entityType: 'order', entityId: orderId }, tx);
      else if ((await tx.cancelRequest.count({ where: { tenantId, orderId } })) === 0) throw ApiError.conflict('The customer hasn’t asked to cancel this order.');
    });
  }

  /** `work` on an order, for whoever placed it. Its trail is the order's own history: the activity log is about staff. */
  private byCustomer(tenantSlug: string, orderId: string, visitor: OrderVisitor, work: (tx: Prisma.TransactionClient, actor: Actor, status: OrderStatus) => Promise<void>): Promise<Actor> {
    return this.prisma.$transaction(async (tx) => {
      const where = { id: orderId, channel: 'online', tenant: { slug: tenantSlug } } as const;
      const order = await tx.order.findFirst({ where, select: { tenantId: true, idempotencyKey: true, customerId: true } });
      if (!order) throw ApiError.notFound('Order');
      if (!placedBy(order, visitor)) throw new ApiError(HttpStatus.FORBIDDEN, 'not_your_order', 'Only the person who placed this order can do that.');
      const actor: Actor = { tenantId: order.tenantId, userId: null };
      await lockOrder(tx, actor.tenantId, orderId);
      const { status } = await tx.order.findFirstOrThrow({ where: { tenantId: actor.tenantId, id: orderId }, select: { status: true } });
      await work(tx, actor, status);
      return actor;
    });
  }

  private async refund({ tenantId, userId: actorUserId }: Actor, orderId: string, moneyReturned: boolean): Promise<void> {
    const payment = await this.prisma.payment.findFirst({
      where: { tenantId, orderId, status: { in: ['succeeded', 'authorized'] }, refundedAt: null, order: { status: 'cancelled' } },
      select: { id: true, amountPence: true, providerReference: true, provider: true },
    });
    if (!payment) return; // declined, or refunded already
    const { id, amountPence, providerReference, provider } = payment;
    const byStaff = paymentMethod(provider) !== 'online';
    if (byStaff && !moneyReturned) return; // owed until someone says that they gave it back
    let reference: string;
    try {
      if (byStaff) reference = 'by_staff';
      else if (!providerReference) throw new Error('Paid without a reference');
      else ({ reference } = await this.orderPayments.refund(provider, { idempotencyKey: orderId, chargeReference: providerReference, amountPence }));
    } catch (error) {
      this.logger.error(`Refund failed for order ${orderId}`, error instanceof Error ? error.stack : undefined);
      return; // still owed: the order's page says so and offers to try again
    }
    await this.prisma.$transaction(async (tx) => {
      // Two people at once: the provider refunds once for the same key, and only one of them records it.
      const { count } = await tx.payment.updateMany({ where: { tenantId, id, refundedAt: null }, data: { refundedAt: this.clock.now(), refundReference: reference } });
      if (count === 0) return;
      if (actorUserId) await this.audit.record({ tenantId, actorUserId, action: 'order.refunded', entityType: 'order', entityId: orderId, changes: { amountPence } }, tx);
    });
  }

  /** Takes back one wrong tap. Already taken back answers 200; moved on since then is a 409. */
  undo(auth: AuthContext, orderId: string, undo: Undo): Promise<KitchenOrder> {
    const { tenantId, userId: actorUserId } = auth;
    return this.change(auth, orderId, async (tx, status, isDelivery) => {
      const movedOn = () => ApiError.conflict('This order has moved on, so that can’t be undone any more.');
      const record = (changes?: Prisma.InputJsonObject) =>
        this.audit.record({ tenantId, actorUserId, action: `order.undo_${undo.step}`, entityType: 'order', entityId: orderId, changes }, tx);

      if (undo.step !== 'prep') {
        const taps: Record<typeof undo.step, [from: OrderStatus, to: OrderStatus]> = {
          accept: ['accepted', 'placed'],
          send_out: ['out_for_delivery', 'ready'],
          complete: ['completed', isDelivery ? 'out_for_delivery' : 'ready'],
        };
        const [from, to] = taps[undo.step];
        if (status === to) return;
        if (status !== from) throw movedOn();
        if (undo.step === 'complete') {
          const since = new Date(this.clock.now().getTime() - UNDO_COLLECTED_MINUTES * 60_000);
          const recent = await tx.orderStatusEvent.count({ where: { tenantId, orderId, toStatus: 'completed', createdAt: { gte: since } } });
          if (recent === 0) throw ApiError.conflict(`Handed over more than ${UNDO_COLLECTED_MINUTES} minutes ago, so it can’t be undone.`);
        }
        await setStatus(tx, auth, orderId, from, to, undo.step === 'send_out' ? { driverId: null } : {});
        return record();
      }

      const lines = await tx.orderLine.findMany({ where: { tenantId, orderId }, select: { id: true, prepStatus: true } });
      const now = new Map(lines.map((l) => [l.id, l.prepStatus]));
      if (undo.lines.some((l) => !now.has(l.id))) throw ApiError.notFound('Dish');
      const back = undo.lines.filter((l) => now.get(l.id) !== l.to);
      if (back.length === 0) return;
      if (back.some((l) => now.get(l.id) !== undo.from) || !['accepted', 'preparing', 'ready'].includes(status)) throw movedOn();
      for (const { id, to } of back) {
        await tx.orderLine.update({ where: { id, tenantId, orderId }, data: { prepStatus: to } });
        now.set(id, to);
      }
      const next = [...now.values()].every((s) => s === 'waiting') ? 'accepted' : 'preparing';
      if (next !== status) await setStatus(tx, auth, orderId, status, next);
      return record({ from: undo.from, lines: back });
    });
  }

  /** `rule`: the status it must come from, and what to say if it doesn't. */
  private step(auth: AuthContext, orderId: string, to: OrderStatus, rule: (isDelivery: boolean) => [from: OrderStatus, refusal: string]): Promise<KitchenOrder> {
    return this.change(auth, orderId, async (tx, status, isDelivery, unpaid) => {
      const [from, refusal] = rule(isDelivery);
      if (PROGRESS.indexOf(status) >= PROGRESS.indexOf(to)) return; // already done
      if (status !== from) throw ApiError.conflict(status === 'cancelled' ? 'This order was cancelled.' : refusal);
      if (to === 'completed' && unpaid) throw ApiError.conflict('This order hasn’t been paid. Take the money first.');
      await setStatus(tx, auth, orderId, from, to, to === 'out_for_delivery' ? { deliveryProblem: null } : {});
      await this.audit.record(
        { tenantId: auth.tenantId, actorUserId: auth.userId, action: `order.${to}`, entityType: 'order', entityId: orderId },
        tx,
      );
    });
  }

  private change(
    auth: AuthContext,
    orderId: string,
    work: (tx: Prisma.TransactionClient, status: OrderStatus, isDelivery: boolean, unpaid: boolean) => Promise<void>,
  ): Promise<KitchenOrder> {
    const { tenantId } = auth;
    return this.prisma.$transaction(async (tx) => {
      // Without this lock, two stations finishing at once would each see the other's dish unfinished.
      await lockOrder(tx, tenantId, orderId);
      const order = await tx.order.findFirst({ where: { ...ownOrders(auth), id: orderId }, select: { ...originSelect, status: true, fulfilment: true } });
      if (!order) throw ApiError.notFound('Order');
      await work(tx, order.status, order.fulfilment === 'delivery', toOrigin(order).unpaid);
      return toKitchenOrder(await tx.order.findFirstOrThrow({ where: { tenantId, id: orderId }, select: kitchenSelect }));
    });
  }
}
