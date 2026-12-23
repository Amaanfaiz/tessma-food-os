import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { withWriteErrors } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SUGGESTED_SETTINGS, type CateringItemView, type CateringMenu, type ItemChange, type NewItem, type QuoteSettings } from './quotes.schemas.js';

const select = { id: true, kind: true, name: true, description: true, pricePence: true, minGuests: true, isActive: true } as const satisfies Prisma.CateringItemSelect;
const messages = { notFound: 'Catering item', conflict: 'There is already something with this name.' };

/** Packages, extras and the rules for quotes. Changing them never changes a quote that was made (ADR 0024). */
@Injectable()
export class CateringMenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(tenantId: string): Promise<CateringMenu> {
    const items = await this.prisma.cateringItem.findMany({ where: { tenantId }, orderBy: [{ kind: 'asc' }, { pricePence: 'asc' }, { name: 'asc' }], select });
    return { items, settings: await this.settings(tenantId) };
  }

  async settings(tenantId: string, db: Prisma.TransactionClient = this.prisma): Promise<QuoteSettings> {
    return (await db.cateringSettings.findUnique({ where: { tenantId }, omit: { tenantId: true } })) ?? SUGGESTED_SETTINGS;
  }

  async add({ tenantId, userId }: AuthContext, item: NewItem): Promise<CateringItemView> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const row = await tx.cateringItem.create({ data: { tenantId, ...item, minGuests: item.kind === 'package' ? item.minGuests : 1 }, select });
          await this.audit.record({ tenantId, actorUserId: userId, action: 'catering_item.created', entityType: 'catering_item', entityId: row.id, changes: { ...item } }, tx);
          return row;
        }),
      messages,
    );
  }

  async change({ tenantId, userId }: AuthContext, id: string, item: ItemChange): Promise<CateringItemView> {
    return withWriteErrors(
      () =>
        this.prisma.$transaction(async (tx) => {
          const row = await tx.cateringItem.update({ where: { tenantId_id: { tenantId, id } }, data: item, select });
          await this.audit.record({ tenantId, actorUserId: userId, action: 'catering_item.updated', entityType: 'catering_item', entityId: id, changes: { ...item } }, tx);
          return row;
        }),
      messages,
    );
  }

  async saveSettings({ tenantId, userId }: AuthContext, settings: QuoteSettings): Promise<QuoteSettings> {
    await this.prisma.$transaction(async (tx) => {
      await tx.cateringSettings.upsert({ where: { tenantId }, create: { tenantId, ...settings }, update: settings });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'catering_settings.updated', entityType: 'catering_settings', entityId: tenantId, changes: { ...settings } }, tx);
    });
    return this.settings(tenantId);
  }
}
