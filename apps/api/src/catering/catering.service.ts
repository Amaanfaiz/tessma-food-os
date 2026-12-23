import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { localTime } from '../collection/collection-slots.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CATERING_VIEWS,
  type EnquiryDetail,
  type EnquirySummary,
  type EnquiryUpdate,
  type ListEnquiries,
  type NewCateringEnquiry,
} from './catering.schemas.js';
import { QuotesService, quoteState } from './quotes.service.js';

const summarySelect = {
  id: true,
  status: true,
  eventType: true,
  eventDate: true,
  guests: true,
  customerName: true,
  createdAt: true,
  quotes: { select: { version: true, answer: true, validUntil: true, totalPence: true }, orderBy: { version: 'desc' }, take: 1 },
} as const satisfies Prisma.CateringEnquirySelect;

const toSummary = (e: Prisma.CateringEnquiryGetPayload<{ select: typeof summarySelect }>, today: string): EnquirySummary => ({
  id: e.id,
  reference: orderReference(e.id),
  status: e.status,
  eventType: e.eventType,
  eventDate: e.eventDate.toISOString().slice(0, 10),
  guests: e.guests,
  customerName: e.customerName,
  createdAt: e.createdAt.toISOString(),
  quote: e.quotes[0] ? { state: quoteState(e.quotes[0], e.quotes[0].version, e.status, today), totalPence: e.quotes[0].totalPence } : null,
});

const invalid = (path: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path, message }]);

/** Catering enquiries: customers send them, admins follow them up (ADR 0011). */
@Injectable()
export class CateringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly quotes: QuotesService,
    private readonly clock: Clock,
  ) {}

  async send(tenantSlug: string, { idempotencyKey, eventDate, name, phone, email, ...event }: NewCateringEnquiry): Promise<{ reference: string }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, locations: { where: { isActive: true }, select: { timeZone: true }, orderBy: { id: 'asc' }, take: 1 } },
    });
    if (!tenant || tenant.locations.length === 0) throw ApiError.notFound('Kitchen');
    const where = { tenantId_idempotencyKey: { tenantId: tenant.id, idempotencyKey } };
    // First, so that a retry after midnight still finds what was sent before it.
    const sent = await this.prisma.cateringEnquiry.findUnique({ where, select: { id: true } });
    if (sent) return { reference: orderReference(sent.id) };

    const today = localTime(this.clock.now(), tenant.locations[0].timeZone).date;
    if (eventDate < today) throw invalid('eventDate', 'Choose a date that is still to come.');
    if (Number(eventDate.slice(0, 4)) > Number(today.slice(0, 4)) + 3) throw invalid('eventDate', 'Check the year.');

    try {
      const { id } = await this.prisma.cateringEnquiry.create({
        data: {
          tenantId: tenant.id,
          idempotencyKey,
          ...event,
          eventDate: new Date(`${eventDate}T00:00:00Z`),
          customerName: name,
          customerPhone: phone,
          customerEmail: email,
        },
        select: { id: true },
      });
      return { reference: orderReference(id) };
    } catch (error) {
      // Pressed twice at once: the other request saved it.
      const other = prismaErrorCode(error) === 'P2002' ? await this.prisma.cateringEnquiry.findUnique({ where, select: { id: true } }) : null;
      if (other) return { reference: orderReference(other.id) };
      throw error;
    }
  }

  async list(tenantId: string, { view, cursor, limit }: ListEnquiries): Promise<{ enquiries: EnquirySummary[]; nextCursor: string | null }> {
    const rows = await this.prisma.cateringEnquiry.findMany({
      where: { tenantId, status: { in: [...CATERING_VIEWS[view]] } },
      // Open: the event that comes first. Closed: newest first.
      orderBy: view === 'open' ? [{ eventDate: 'asc' }, { id: 'asc' }] : [{ id: 'desc' }],
      ...(cursor ? { cursor: { tenantId_id: { tenantId, id: cursor } }, skip: 1 } : {}),
      take: limit + 1,
      select: summarySelect,
    });
    const page = rows.slice(0, limit);
    const today = await this.quotes.today(tenantId);
    return { enquiries: page.map((e) => toSummary(e, today)), nextCursor: rows.length > limit ? page[page.length - 1].id : null };
  }

  async get(tenantId: string, enquiryId: string, db: Prisma.TransactionClient = this.prisma): Promise<EnquiryDetail> {
    const row = await db.cateringEnquiry.findFirst({
      where: { tenantId, id: enquiryId },
      select: {
        ...summarySelect,
        venue: true,
        budgetPence: true,
        dietaryNeeds: true,
        message: true,
        customerPhone: true,
        customerEmail: true,
        events: {
          select: { status: true, note: true, createdAt: true, actor: { select: { name: true } } },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!row) throw ApiError.notFound('Enquiry');
    const { venue, budgetPence, dietaryNeeds, message, customerPhone, customerEmail, events } = row;
    return {
      ...toSummary(row, await this.quotes.today(tenantId, db)),
      venue,
      budgetPence,
      dietaryNeeds,
      message,
      customerPhone,
      customerEmail,
      quotes: await this.quotes.list(tenantId, enquiryId, row.status, db),
      history: events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt.toISOString(), by: e.actor?.name ?? null })),
    };
  }

  async update(auth: AuthContext, enquiryId: string, { status, note }: EnquiryUpdate): Promise<EnquiryDetail> {
    const { tenantId, userId } = auth;
    return this.prisma.$transaction(async (tx) => {
      // One update at a time, so the last line of the history is always the status shown.
      await tx.$queryRaw`SELECT 1 FROM catering_enquiries WHERE tenant_id = ${tenantId}::uuid AND id = ${enquiryId}::uuid FOR UPDATE`;
      const before = await tx.cateringEnquiry.findFirst({ where: { tenantId, id: enquiryId }, select: { status: true } });
      if (!before) throw ApiError.notFound('Enquiry');
      if (before.status === status && !note) throw invalid('note', 'Write a note, or choose another status.');
      await tx.cateringEnquiry.update({ where: { tenantId_id: { tenantId, id: enquiryId } }, data: { status } });
      await tx.cateringEnquiryEvent.create({ data: { tenantId, enquiryId, status, note, actorUserId: userId } });
      // The note itself stays out of the audit log: it may say something about a person.
      const changes = { status, noteAdded: note !== '' };
      await this.audit.record({ tenantId, actorUserId: userId, action: 'catering_enquiry.updated', entityType: 'catering_enquiry', entityId: enquiryId, changes }, tx);
      return this.get(tenantId, enquiryId, tx);
    });
  }
}
