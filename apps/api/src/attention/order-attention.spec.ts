import { orderAttention, type WatchedOrder } from './order-attention.js';

const now = new Date('2026-12-15T13:00:00Z');
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const order = (over: Partial<WatchedOrder>): WatchedOrder => ({
  status: 'placed', createdAt: at(-60), collectionAt: at(60), deliverUntil: null, deliveryProblem: null,
  payment: { status: 'succeeded', refundedAt: null }, leadMinutes: 20, ...over,
});
const kind = (over: Partial<WatchedOrder>) => orderAttention(order(over), now);

describe('orderAttention', () => {
  it('not accepted: only once the kitchen has to start, and never in the first minutes', () => {
    expect(kind({ collectionAt: at(21) })).toBeNull();
    expect(kind({ collectionAt: at(20) })).toBe('not_accepted');
    expect(kind({ collectionAt: at(20), createdAt: at(-4) })).toBeNull();
    expect(kind({ collectionAt: at(-90), deliverUntil: at(-60) })).toBe('not_accepted');
    expect(kind({ collectionAt: at(20), status: 'accepted' })).toBeNull();
  });

  it('late: to cook, or to deliver. A cooked order that waits to be collected is not', () => {
    expect(kind({ status: 'preparing', collectionAt: at(-1) })).toBe('late');
    expect(kind({ status: 'preparing', collectionAt: at(0) })).toBeNull();
    expect(kind({ status: 'preparing', collectionAt: at(-30), deliverUntil: at(-1) })).toBe('late_delivery');
    expect(kind({ status: 'out_for_delivery', collectionAt: at(-30), deliverUntil: at(1) })).toBeNull();
    expect(kind({ status: 'out_for_delivery', collectionAt: at(-30), deliverUntil: at(-1) })).toBe('late_delivery');
    expect(kind({ status: 'ready', collectionAt: at(-30) })).toBeNull();
    expect(kind({ status: 'completed', collectionAt: at(-90), deliverUntil: at(-60) })).toBeNull();
  });

  it('brought back, and money still owed', () => {
    expect(kind({ status: 'ready', deliveryProblem: 'nobody_home', deliverUntil: at(-1) })).toBe('brought_back');
    expect(kind({ status: 'cancelled' })).toBe('refund');
    expect(kind({ status: 'cancelled', payment: { status: 'succeeded', refundedAt: at(-1) } })).toBeNull();
    expect(kind({ status: 'cancelled', payment: { status: 'failed', refundedAt: null } })).toBeNull();
    expect(kind({ status: 'cancelled', payment: null })).toBeNull();
  });
});
