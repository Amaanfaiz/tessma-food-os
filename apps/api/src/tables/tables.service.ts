import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import { tillProvider, type TillMethod } from '../payments/till-payment.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockTable, openBillOf, tableChanged } from './table-bill.js';
import type { ChangeTable, Floor, NewTable, PaidBill, PayBill, TableDetail, TableDto } from './tables.schemas.js';

const tableSelect = { id: true, label: true, seats: true, isActive: true } as const;
const WRITE_ERRORS = { notFound: 'Table', conflict: 'This kitchen already has a table with that name.' };
/** "Table 2" before "Table 10". */
const byLabel = (a: TableDto, b: TableDto) => a.label.localeCompare(b.label, 'en-GB', { numeric: true });

/**
 * Tables, and the bill of the guests at each (ADR 0028). Every round of dishes is an ordinary till order,
 * so the kitchen needs nothing special; the bill only holds them together until the guests pay.
 */
@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Every table of a kitchen, switched-off ones included, and how the guests there are doing. */
  async floor(tenantId: string, locationId: string): Promise<Floor> {
    const { timeZone: _, ...location } = await this.location(tenantId, locationId);
    const tables = await this.prisma.diningTable.findMany({
      where: { tenantId, locationId },
      select: {
        ...tableSelect,
        bills: { where: { closedAt: null }, select: { id: true, openedAt: true, orders: { where: { status: { not: 'cancelled' } }, select: { status: true, totalPence: true } } } },
      },
    });
    return {
      now: this.clock.now().toISOString(),
      location,
      tables: tables
        .map(({ bills: [bill], ...table }) => ({
          ...table,
          bill: bill
            ? {
                id: bill.id,
                openedAt: bill.openedAt.toISOString(),
                totalPence: bill.orders.reduce((n, o) => n + o.totalPence, 0),
                ready: bill.orders.filter((o) => o.status === 'ready').length,
                cooking: bill.orders.filter((o) => o.status !== 'ready' && o.status !== 'completed').length,
              }
            : null,
        }))
        .sort(byLabel),
    };
  }

  async detail(tenantId: string, locationId: string, tableId: string): Promise<TableDetail> {
    const location = await this.location(tenantId, locationId);
    const found = await this.prisma.diningTable.findFirst({
      where: { tenantId, locationId, id: tableId },
      select: {
        ...tableSelect,
        bills: {
          where: { closedAt: null },
          select: {
            id: true,
            openedAt: true,
            orders: {
              orderBy: { id: 'asc' },
              select: {
                id: true,
                status: true,
                createdAt: true,
                allergies: true,
                totalPence: true,
                vatPence: true,
                events: { orderBy: { id: 'asc' }, take: 1, select: { actor: { select: { name: true } } } },
                lines: { orderBy: { id: 'asc' }, select: { id: true, productName: true, modifiers: true, quantity: true, note: true, lineTotalPence: true, brand: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (!found) throw ApiError.notFound('Table');
    const { bills: [bill], ...table } = found;
    const counted = bill?.orders.filter((o) => o.status !== 'cancelled') ?? [];
    return {
      now: this.clock.now().toISOString(),
      location,
      table,
      bill: bill
        ? {
            id: bill.id,
            openedAt: bill.openedAt.toISOString(),
            totalPence: counted.reduce((n, o) => n + o.totalPence, 0),
            vatPence: counted.reduce((n, o) => n + o.vatPence, 0),
            rounds: bill.orders.map((o) => ({
              id: o.id,
              reference: orderReference(o.id),
              status: o.status,
              sentAt: o.createdAt.toISOString(),
              by: o.events[0]?.actor?.name ?? null,
              allergies: o.allergies,
              totalPence: o.totalPence,
              lines: o.lines.map((l) => ({
                id: l.id,
                name: l.productName,
                brandName: l.brand.name,
                options: (l.modifiers as { name: string }[]).map((m) => m.name),
                quantity: l.quantity,
                note: l.note,
                lineTotalPence: l.lineTotalPence,
              })),
            })),
          }
        : null,
    };
  }

  async add({ tenantId, userId: actorUserId }: AuthContext, locationId: string, input: NewTable): Promise<TableDto> {
    await this.location(tenantId, locationId);
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const table = await tx.diningTable.create({ data: { tenantId, locationId, ...input }, select: tableSelect });
          await this.audit.record({ tenantId, actorUserId, action: 'table.created', entityType: 'dining_table', entityId: table.id, changes: input }, tx);
          return table;
        }),
      WRITE_ERRORS,
    );
  }

  async change({ tenantId, userId: actorUserId }: AuthContext, locationId: string, tableId: string, input: ChangeTable): Promise<TableDto> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          await lockTable(tx, tenantId, locationId, tableId);
          if (input.isActive === false && (await openBillOf(tx, tenantId, tableId))) throw ApiError.conflict('Guests are at this table. It can be switched off once they have paid.');
          const table = await tx.diningTable.update({ where: { tenantId_id: { tenantId, id: tableId } }, data: input, select: tableSelect });
          await this.audit.record({ tenantId, actorUserId, action: 'table.updated', entityType: 'dining_table', entityId: tableId, changes: input }, tx);
          return table;
        }),
      WRITE_ERRORS,
    );
  }

  /** The guests pay everything at once and the table is free. Asking twice changes nothing. */
  async pay({ tenantId, userId: actorUserId }: AuthContext, locationId: string, tableId: string, billId: string, { method, expectedTotalPence }: PayBill): Promise<PaidBill> {
    return this.prisma.$transaction(async (tx) => {
      const { label } = await lockTable(tx, tenantId, locationId, tableId);
      const bill = await tx.tableBill.findFirst({ where: { tenantId, tableId, id: billId }, select: { closedAt: true, paidBy: true } });
      if (!bill) throw ApiError.notFound('Bill');
      // A round that is being cancelled right now is waited for, so it isn't charged.
      await tx.$queryRaw`SELECT 1 FROM orders WHERE tenant_id = ${tenantId}::uuid AND table_bill_id = ${billId}::uuid ORDER BY id FOR UPDATE`;
      const charged = { tenantId, tableBillId: billId, status: { not: 'cancelled' } } as const;
      if (bill.closedAt) {
        if (bill.paidBy !== method) throw tableChanged('This bill has already been settled.');
        // What was paid then, even if a round was cancelled and given back since.
        const paid = await tx.payment.aggregate({ where: { tenantId, status: 'succeeded', order: { tenantId, tableBillId: billId } }, _sum: { amountPence: true } });
        return { totalPence: paid._sum.amountPence ?? 0, method: bill.paidBy as TillMethod | null };
      }
      const totalPence = (await tx.order.aggregate({ where: charged, _sum: { totalPence: true } }))._sum.totalPence ?? 0;
      if (totalPence !== expectedTotalPence) throw tableChanged('The bill has changed. Tell the guests the new total.');
      if (totalPence > 0 && !method) throw new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path: 'method', message: 'Choose cash or card.' }]);
      if (totalPence === 0 && method) throw ApiError.conflict('There is nothing to pay.');
      if (method) await tx.payment.updateMany({ where: { tenantId, order: charged }, data: { status: 'succeeded', provider: tillProvider(method) } });
      await tx.tableBill.update({ where: { tenantId_id: { tenantId, id: billId } }, data: { closedAt: this.clock.now(), closedById: actorUserId, paidBy: method } });
      const changes = method ? { table: label, method, amountPence: totalPence } : { table: label };
      await this.audit.record({ tenantId, actorUserId, action: method ? 'table.paid' : 'table.freed', entityType: 'dining_table', entityId: tableId, changes }, tx);
      return { totalPence, method };
    });
  }

  private async location(tenantId: string, locationId: string) {
    const location = await this.prisma.location.findFirst({ where: { tenantId, id: locationId }, select: { id: true, name: true, timeZone: true } });
    if (!location) throw ApiError.notFound('Location');
    return location;
  }
}
