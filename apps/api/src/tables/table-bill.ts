import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';

export const tableChanged = (message: string) => new ApiError(HttpStatus.CONFLICT, 'table_changed', message);

/**
 * Do this first in everything that changes a table or its bill: whoever comes second waits, and then sees
 * what the first one did. So a round can't be added to a bill while it is being paid.
 */
export async function lockTable(tx: Prisma.TransactionClient, tenantId: string, locationId: string, tableId: string) {
  await tx.$queryRaw`SELECT 1 FROM dining_tables WHERE tenant_id = ${tenantId}::uuid AND id = ${tableId}::uuid FOR UPDATE`;
  const table = await tx.diningTable.findFirst({ where: { tenantId, locationId, id: tableId }, select: { id: true, label: true, seats: true, isActive: true } });
  if (!table) throw ApiError.notFound('Table');
  return table;
}

export const openBillOf = (tx: Prisma.TransactionClient, tenantId: string, tableId: string) =>
  tx.tableBill.findFirst({ where: { tenantId, tableId, closedAt: null }, select: { id: true } });

/** The bill a new round goes on; the first round starts it. Refuses if the waiter was looking at other guests. */
export async function billForRound(tx: Prisma.TransactionClient, tenantId: string, locationId: string, tableId: string, seen: string | null): Promise<{ id: string; label: string }> {
  const { label, isActive } = await lockTable(tx, tenantId, locationId, tableId);
  if (!isActive) throw ApiError.conflict('This table is switched off.');
  const open = await openBillOf(tx, tenantId, tableId);
  if ((open?.id ?? null) !== seen) {
    throw tableChanged(open ? 'Someone else has just sent an order for this table. Look at it, then send yours.' : 'This table has been paid in the meantime. If your guests are new, send the order again.');
  }
  return { id: open?.id ?? (await tx.tableBill.create({ data: { tenantId, tableId }, select: { id: true } })).id, label };
}
