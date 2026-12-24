import type { DeliveryProblem, OrderStatus, PaymentStatus } from '../generated/prisma/enums.js';
import type { OrderKind } from './attention.schemas.js';

/** A new order gets this long before we say that nobody has accepted it. */
export const ACCEPT_MINUTES = 5;
const MINUTE = 60_000;

export interface WatchedOrder {
  status: OrderStatus;
  createdAt: Date;
  collectionAt: Date;
  /** null = collected. */
  deliverUntil: Date | null;
  deliveryProblem: DeliveryProblem | null;
  payment: { status: PaymentStatus; refundedAt: Date | null } | null;
  /** How long the kitchen needs for an order. */
  leadMinutes: number;
}

/** Why somebody should look at this order now, or null (ADR 0026). */
export function orderAttention(o: WatchedOrder, now: Date): OrderKind | null {
  if (o.status === 'cancelled') return o.payment?.status === 'succeeded' && !o.payment.refundedAt ? 'refund' : null;
  if (o.status === 'ready' && o.deliveryProblem) return 'brought_back';
  if (o.status === 'placed') {
    // An order for tomorrow can wait until the kitchen has to start.
    const mustStart = o.collectionAt.getTime() - o.leadMinutes * MINUTE;
    if (Math.max(mustStart, o.createdAt.getTime() + ACCEPT_MINUTES * MINUTE) <= now.getTime()) return 'not_accepted';
  }
  if (['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(o.status) && o.deliverUntil && o.deliverUntil < now) return 'late_delivery';
  if ((o.status === 'accepted' || o.status === 'preparing') && o.collectionAt < now) return 'late';
  return null;
}
