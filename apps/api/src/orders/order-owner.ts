import type { OrderStatus } from '../generated/prisma/enums.js';

/**
 * Who is looking at an order's page (ADR 0041). The page's address may be shared, so it proves nothing. The checkout's key does:
 * only the browser that ordered ever had it, and no answer of ours repeats it. So does a session of the account that ordered.
 */
export interface OrderVisitor {
  key: string | null;
  customerId: string | null;
}
export const NOBODY: OrderVisitor = { key: null, customerId: null };
/** The header the key comes in. */
export const ORDER_KEY_HEADER = 'x-order-key';

export const placedBy = (order: { idempotencyKey: string; customerId: string | null }, { key, customerId }: OrderVisitor): boolean =>
  (key !== null && key === order.idempotencyKey) || (customerId !== null && customerId === order.customerId);

/** The kitchen has it, and no driver yet: they can still ask. */
const CAN_ASK: OrderStatus[] = ['accepted', 'preparing', 'ready'];
export const canAskToCancel = (status: OrderStatus): boolean => CAN_ASK.includes(status);

/** For whoever ordered, never for a friend with the link. */
export interface OwnOrder {
  /** Until the kitchen accepts it. */
  canCancel: boolean;
  /** After that, once. */
  canAsk: boolean;
  /** `declined`: the kitchen said no. Yes = the order is cancelled. */
  request: { declined: boolean } | null;
}
export const toOwnOrder = (status: OrderStatus, request: { declinedAt: Date | null } | null): OwnOrder => ({
  canCancel: status === 'placed',
  canAsk: canAskToCancel(status) && request === null,
  request: request && { declined: request.declinedAt !== null },
});
