import type { AuthContext } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { OrderStatus } from '../generated/prisma/enums.js';

/** The normal life of an order. A step already passed is not an error (double tap, two screens). */
export const PROGRESS: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed'];

export interface OrderStep {
  status: OrderStatus;
  at: string;
}

/**
 * When each step of the way was reached, up to where the order is now (ADR 0034). A step that was undone is gone, with everything
 * after it; doing it again gives it the new time. A cancelled order keeps the steps it had, and when it was cancelled.
 */
export function stepTimes(events: { fromStatus: OrderStatus | null; toStatus: OrderStatus; createdAt: Date }[]): OrderStep[] {
  const times = new Map<OrderStatus, string>();
  for (const { fromStatus, toStatus, createdAt } of events) {
    const to = PROGRESS.indexOf(toStatus);
    if (fromStatus && to !== -1 && to < PROGRESS.indexOf(fromStatus)) {
      for (const later of PROGRESS.slice(to + 1)) times.delete(later);
    } else {
      times.set(toStatus, createdAt.toISOString());
    }
  }
  return [...PROGRESS, 'cancelled' as const].flatMap((status) => {
    const at = times.get(status);
    return at ? [{ status, at }] : [];
  });
}

/** Do this first in every step: whoever comes second waits, and then sees what the first one did. */
export async function lockOrder(tx: Prisma.TransactionClient, tenantId: string, orderId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM orders WHERE tenant_id = ${tenantId}::uuid AND id = ${orderId}::uuid FOR UPDATE`;
}

/**
 * Accepts a new order without a tap, if its kitchen works that way right now (ADR 0032). Call it in the transaction that places the order.
 * One with an allergy always waits for a person (ADR 0021).
 */
export async function autoAccept(tx: Prisma.TransactionClient, tenantId: string, orderId: string): Promise<void> {
  const { count } = await tx.order.updateMany({
    where: { tenantId, id: orderId, status: 'placed', allergies: null, location: { autoAccept: true } },
    data: { status: 'accepted' },
  });
  if (count === 0) return;
  await tx.orderStatusEvent.create({ data: { tenantId, orderId, fromStatus: 'placed', toStatus: 'accepted', note: 'Accepted automatically' } });
}

/** Who does it. null = the customer, or the system. */
export type Actor = Pick<AuthContext, 'tenantId'> & { userId: string | null };

/** The new status and its line in the order's history. `also`: what changes with it. */
export async function setStatus(
  tx: Prisma.TransactionClient,
  { tenantId, userId }: Actor,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  also: Prisma.OrderUncheckedUpdateInput = {},
): Promise<void> {
  await tx.order.update({ where: { tenantId_id: { tenantId, id: orderId } }, data: { ...also, status: to } });
  await tx.orderStatusEvent.create({ data: { tenantId, orderId, fromStatus: from, toStatus: to, actorUserId: userId } });
}
