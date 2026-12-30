import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { CollectionService } from '../collection/collection.service.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import type { Prisma } from '../generated/prisma/client.js';
import { autoAccept } from '../orders/order-status.js';
import { NOT_PAID_YET, tillProvider } from '../payments/till-payment.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BasketService } from '../storefront/basket.service.js';
import { toOrderLines } from '../storefront/order-lines.js';
import { StorefrontService } from '../storefront/storefront.service.js';
import { billForRound } from '../tables/table-bill.js';
import type { TableOrder, TillMenu, TillOrder, TillReceipt } from './till.schemas.js';

const MINUTE = 60_000;
const existingSelect = { id: true, totalPence: true, requestHash: true } as const;
type Existing = { id: string; totalPence: number; requestHash: string };

/**
 * Orders that staff take at the counter or by phone (ADR 0022). Priced and stored like an online
 * order, so the kitchen screen and the sales figures need nothing special. Staff can't set a price.
 */
@Injectable()
export class TillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storefront: StorefrontService,
    private readonly baskets: BasketService,
    private readonly collection: CollectionService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Every brand's menu at this kitchen, in one answer. */
  async menu(tenantId: string, locationId: string): Promise<TillMenu> {
    const { tenant, slug, name } = await this.location(this.prisma, tenantId, locationId);
    const brands = await this.prisma.brandLocation.findMany({
      where: { tenantId, locationId, isActive: true, brand: { isActive: true } },
      select: { brand: { select: { slug: true } } },
      orderBy: { brand: { name: 'asc' } },
    });
    const menus = await Promise.all(brands.map((b) => this.storefront.getMenu(tenant.slug, slug, b.brand.slug)));
    return { location: { id: locationId, name }, menus };
  }

  /** Safe to repeat: one idempotency key gives at most one order. */
  async place(auth: AuthContext, locationId: string, order: TillOrder | TableOrder): Promise<TillReceipt> {
    const { tenantId } = auth;
    const requestHash = createHash('sha256').update(JSON.stringify(['till', locationId, order])).digest('hex');
    const find = () => this.prisma.order.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: order.idempotencyKey } }, select: existingSelect });
    let placed: Existing | null = await find();
    if (!placed) {
      try {
        placed = await this.prisma.$transaction((tx) => this.create(tx, auth, locationId, order, requestHash));
      } catch (error) {
        // The same order arrived twice at once: the other request stored it. Join it. At a table this one
        // waited for the other, and then found a bill it didn't expect.
        placed = prismaErrorCode(error) === 'P2002' || error instanceof ApiError ? await find() : null;
        if (!placed) throw error;
      }
    }
    if (placed.requestHash !== requestHash) {
      throw new ApiError(HttpStatus.CONFLICT, 'already_ordered', 'The order did go through before you changed it. Check it before sending another.', [{ path: 'orderId', message: placed.id }]);
    }
    return { id: placed.id, reference: orderReference(placed.id), totalPence: placed.totalPence };
  }

  private async create(tx: Prisma.TransactionClient, auth: AuthContext, locationId: string, order: TillOrder | TableOrder, requestHash: string): Promise<Existing> {
    const { tenantId, userId: actorUserId } = auth;
    const location = await this.location(tx, tenantId, locationId);
    const bill = order.kind === 'table' ? await billForRound(tx, tenantId, locationId, order.tableId, order.billId) : null;
    const quote = await this.baskets.quote(location.tenant.slug, location.slug, { lines: order.lines, usePoints: false }, null, tx);
    const { basket } = quote;
    if (!basket.canCheckout || basket.totalPence !== order.expectedTotalPence) {
      throw new ApiError(HttpStatus.CONFLICT, 'basket_changed', 'The menu has changed. Check the order and tell the customer the new total.');
    }
    const paid = order.payment !== 'later';
    // As soon as the kitchen can. No opening hours or full times here: staff see how busy it is.
    const readyAt = Math.ceil(this.clock.now().getTime() / MINUTE) * MINUTE + (await this.collection.wait(tenantId, locationId, tx)).minutes * MINUTE;
    const placed = await tx.order.create({
      data: {
        tenantId,
        locationId,
        channel: order.kind === 'phone' ? 'phone' : 'counter',
        tableLabel: order.kind === 'eat_in' ? order.table : (bill?.label ?? null),
        tableBillId: bill?.id,
        customerName: (order.kind !== 'table' && order.name) || null,
        customerPhone: order.kind === 'phone' ? order.phone : null,
        allergies: order.allergies,
        status: 'placed',
        collectionAt: new Date(readyAt),
        subtotalPence: basket.subtotalPence,
        vatPence: basket.vatPence,
        totalPence: basket.totalPence,
        idempotencyKey: order.idempotencyKey,
        requestHash,
      },
      select: existingSelect,
    });
    await tx.orderLine.createMany({ data: toOrderLines(tenantId, placed.id, quote, order.lines) });
    await tx.orderStatusEvent.create({ data: { tenantId, orderId: placed.id, toStatus: 'placed', actorUserId } });
    await tx.payment.create({
      data: {
        tenantId,
        orderId: placed.id,
        provider: order.payment === 'later' ? NOT_PAID_YET : tillProvider(order.payment),
        status: paid ? 'succeeded' : 'pending',
        amountPence: placed.totalPence,
      },
    });
    // Who took the money, never the customer's name, phone or allergy: the log can't be changed later.
    await this.audit.record(
      { tenantId, actorUserId, action: 'order.taken', entityType: 'order', entityId: placed.id, changes: { kind: order.kind, payment: order.payment, totalPence: placed.totalPence } },
      tx,
    );
    await autoAccept(tx, tenantId, placed.id);
    return placed;
  }

  private async location(db: Prisma.TransactionClient, tenantId: string, locationId: string) {
    const location = await db.location.findFirst({
      where: { tenantId, id: locationId, isActive: true },
      select: { slug: true, name: true, tenant: { select: { slug: true } } },
    });
    if (!location) throw ApiError.notFound('Location');
    return location;
  }
}
