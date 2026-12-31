import { Injectable } from '@nestjs/common';
import { orderReference } from '../common/order-reference.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Area, AuditPage, ListAudit } from './audit.schemas.js';

const startsWith = (...prefixes: string[]): Prisma.AuditEventWhereInput => ({ OR: prefixes.map((p) => ({ action: { startsWith: p } })) });
const SIGN_INS: Prisma.AuditEventWhereInput = { action: { in: ['auth.sign_in', 'auth.sign_out'] } };
/** Paying a table is daily work, like the orders on its bill. */
const ORDERS = startsWith('order.', 'table.paid', 'table.freed');

const IN_AREA: Record<Area, Prisma.AuditEventWhereInput> = {
  all: {},
  changes: { NOT: [ORDERS, SIGN_INS] },
  menu: startsWith('brand.', 'category.', 'product.', 'modifier', 'tax_rate.'),
  locations: startsWith('location.', 'station.', 'table.created', 'table.updated'),
  team: startsWith('staff.', 'auth.password'),
  discounts: startsWith('discount.', 'loyalty.', 'marketing.', 'campaign.'),
  customers: startsWith('catering_', 'feedback.', 'customer.'),
  orders: ORDERS,
  sign_ins: SIGN_INS,
};

/** Reads the audit log. Writing is AuditService's job. */
@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, { area, actorId, cursor, limit }: ListAudit): Promise<AuditPage> {
    const rows = await this.prisma.auditEvent.findMany({
      where: { tenantId, actorUserId: actorId, ...(cursor && { id: { lt: cursor } }), AND: IN_AREA[area] },
      orderBy: { id: 'desc' }, // ids are made in order of time
      take: limit + 1,
      select: { id: true, createdAt: true, action: true, entityType: true, entityId: true, changes: true, actor: { select: { name: true } } },
    });
    const page = rows.slice(0, limit);
    const names = await this.names(tenantId, page);
    return {
      events: page.map((e) => ({
        id: e.id,
        at: e.createdAt.toISOString(),
        by: e.actor.name,
        action: e.action,
        subject: names.get(e.entityId) ?? null,
        changes: e.changes,
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  /** What the records are called, with one query per kind of record on the page. */
  private async names(tenantId: string, events: { entityType: string; entityId: string }[]): Promise<Map<string, string>> {
    const ids = new Map<string, Set<string>>();
    for (const { entityType, entityId } of events) ids.set(entityType, (ids.get(entityType) ?? new Set()).add(entityId));
    const select = { id: true, name: true } as const;
    const find: Record<string, (where: { tenantId: string; id: { in: string[] } }) => Promise<{ id: string; name: string }[]>> = {
      brand: (where) => this.prisma.brand.findMany({ where, select }),
      category: (where) => this.prisma.category.findMany({ where, select }),
      product: (where) => this.prisma.product.findMany({ where, select }),
      modifier_group: (where) => this.prisma.modifierGroup.findMany({ where, select }),
      modifier: (where) => this.prisma.modifier.findMany({ where, select }),
      tax_rate: (where) => this.prisma.taxRate.findMany({ where, select }),
      location: (where) => this.prisma.location.findMany({ where, select }),
      catering_item: (where) => this.prisma.cateringItem.findMany({ where, select }),
      station: (where) => this.prisma.station.findMany({ where, select }),
      dining_table: async (where) => (await this.prisma.diningTable.findMany({ where, select: { id: true, label: true } })).map((t) => ({ id: t.id, name: t.label })),
      staff_user: (where) => this.prisma.staffUser.findMany({ where, select }),
      discount: async (where) => (await this.prisma.discount.findMany({ where, select: { id: true, code: true } })).map((d) => ({ id: d.id, name: d.code })),
      campaign: async (where) => (await this.prisma.campaign.findMany({ where, select: { id: true, subject: true } })).map((c) => ({ id: c.id, name: c.subject })),
      order_feedback: async (where) =>
        (await this.prisma.orderFeedback.findMany({ where, select: { id: true, orderId: true } })).map((f) => ({ id: f.id, name: orderReference(f.orderId) })),
      // Looked up, never stored: someone who deleted their account is gone from here too.
      customer: (where) => this.prisma.customer.findMany({ where, select }),
      // Known by a reference made from the id.
      order: async (where) => where.id.in.map((id) => ({ id, name: orderReference(id) })),
      catering_enquiry: async (where) => where.id.in.map((id) => ({ id, name: orderReference(id) })),
    };
    const found = await Promise.all([...ids].map(([type, set]) => find[type]?.({ tenantId, id: { in: [...set] } }) ?? []));
    return new Map(found.flat().map(({ id, name }) => [id, name]));
  }
}
