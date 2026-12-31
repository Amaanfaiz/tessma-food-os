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

/** When somebody must have accepted a new order: after a few minutes, but one for tomorrow can wait until the kitchen has to start (ADR 0037). */
export const answerBy = (o: Pick<WatchedOrder, 'createdAt' | 'collectionAt' | 'leadMinutes'>): Date =>
  new Date(Math.max(o.collectionAt.getTime() - o.leadMinutes * MINUTE, o.createdAt.getTime() + ACCEPT_MINUTES * MINUTE));

/** Why somebody should look at this order now, or null (ADR 0026). */
export function orderAttention(o: WatchedOrder, now: Date): OrderKind | null {
  if (o.status === 'cancelled') return (o.payment?.status === 'succeeded' || o.payment?.status === 'authorized') && !o.payment.refundedAt ? 'refund' : null;
  if (o.payment?.status === 'failed') return 'payment_lost'; // the bank let go of the money before we took it
  if (o.status === 'ready' && o.deliveryProblem) return 'brought_back';
  if (o.status === 'placed' && answerBy(o) <= now) return 'not_accepted';
  if (['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(o.status) && o.deliverUntil && o.deliverUntil < now) return 'late_delivery';
  if ((o.status === 'accepted' || o.status === 'preparing') && o.collectionAt < now) return 'late';
  return null;
}
