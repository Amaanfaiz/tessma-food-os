import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { newSessionToken } from '../auth/session-token.js';
import { localTime } from '../collection/collection-slots.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { orderReference } from '../common/order-reference.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CateringStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CateringMenuService } from './catering-menu.service.js';
import { perGuest, priceQuote, type QuoteLine, type QuotePrice } from './quote-price.js';
import type { Answer, NewQuote, PublicQuote, QuoteChoice, QuoteState, QuoteView } from './quotes.schemas.js';

/** £1,000,000: more than this is a slip, and the database counts pence in whole numbers of limited size. */
const MAX_TOTAL = 100_000_000;
const DAY = 86_400_000;
const isOpen = (status: CateringStatus) => status === 'new' || status === 'contacted';
const day = (date: Date) => date.toISOString().slice(0, 10);
const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;
const invalid = (path: string, message: string) => new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path, message }]);

type Row = Prisma.CateringQuoteGetPayload<{ include: { createdBy: { select: { name: true } } } }>;

function toPrice({ guests, lines: json, totalPence, vatRateBps, vatPence, depositPercent, depositPence }: Omit<Row, 'createdBy'>): QuotePrice {
  const lines = json as unknown as QuoteLine[]; // only written by create(), below
  return { guests, lines, perGuestPence: perGuest(lines), totalPence, vatRateBps, vatPence, depositPercent, depositPence, balancePence: totalPence - depositPence };
}

/** Where a quote stands. Worked out, not stored, so it can't be out of date. */
export function quoteState(quote: { version: number; answer: 'accepted' | 'declined' | null; validUntil: Date }, newest: number, status: CateringStatus, today: string): QuoteState {
  if (quote.version < newest) return 'replaced';
  if (quote.answer === 'accepted' && status === 'lost') return 'closed'; // called off afterwards
  if (quote.answer) return quote.answer;
  if (!isOpen(status)) return 'closed';
  return day(quote.validUntil) < today ? 'expired' : 'open';
}

/** Prices for catering enquiries, and the customer's answer (ADR 0024). Not an order: nothing is paid or reserved. */
@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly menu: CateringMenuService,
    private readonly clock: Clock,
  ) {}

  /** Today where the kitchen is. */
  async today(tenantId: string, db: Prisma.TransactionClient = this.prisma): Promise<string> {
    const kitchen = await db.location.findFirst({ where: { tenantId }, orderBy: [{ isActive: 'desc' }, { id: 'asc' }], select: { timeZone: true } });
    return localTime(this.clock.now(), kitchen?.timeZone ?? 'Europe/London').date;
  }

  /** Newest first. */
  async list(tenantId: string, enquiryId: string, status: CateringStatus, db: Prisma.TransactionClient = this.prisma): Promise<QuoteView[]> {
    const rows = await db.cateringQuote.findMany({ where: { tenantId, enquiryId }, orderBy: { version: 'desc' }, include: { createdBy: { select: { name: true } } } });
    const today = await this.today(tenantId, db);
    return rows.map((q) => ({
      ...toPrice(q),
      id: q.id,
      version: q.version,
      state: quoteState(q, rows[0].version, status, today),
      message: q.message,
      validUntil: day(q.validUntil),
      createdAt: q.createdAt.toISOString(),
      by: q.createdBy.name,
      answeredAt: q.answeredAt?.toISOString() ?? null,
      token: q.token,
    }));
  }

  async preview(tenantId: string, enquiryId: string, choice: QuoteChoice): Promise<QuotePrice> {
    if (!(await this.prisma.cateringEnquiry.count({ where: { tenantId, id: enquiryId } }))) throw ApiError.notFound('Enquiry');
    return this.price(tenantId, choice, this.prisma);
  }

  async create({ tenantId, userId }: AuthContext, enquiryId: string, { version, expectedTotalPence, message, ...choice }: NewQuote): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const enquiry = await this.locked(tx, tenantId, enquiryId);
      const newest = enquiry.quotes[0];
      if (newest?.answer === 'accepted') throw ApiError.conflict('The customer has accepted a quote, so there can’t be a new one.');
      if (!isOpen(enquiry.status)) throw ApiError.conflict('This enquiry is finished. Set it to Contacted first.');
      if (version !== (newest?.version ?? 0) + 1) throw ApiError.conflict('Another quote was made in the meantime. Look at it first.');
      const today = await this.today(tenantId, tx);
      if (day(enquiry.eventDate) < today) throw ApiError.conflict('The event is over.');
      const { lines, perGuestPence: _p, balancePence: _b, ...price } = await this.price(tenantId, choice, tx);
      if (price.totalPence !== expectedTotalPence) throw ApiError.conflict('The prices have changed. Check the new total and try again.');
      const { validDays } = await this.menu.settings(tenantId, tx);
      const lastDay = new Date(Date.parse(`${today}T00:00:00Z`) + validDays * DAY);
      await tx.cateringQuote.create({
        data: {
          tenantId,
          enquiryId,
          version,
          token: newSessionToken(),
          ...price,
          lines: lines.map((l) => ({ ...l })),
          message,
          validUntil: lastDay < enquiry.eventDate ? lastDay : enquiry.eventDate,
          createdById: userId,
        },
      });
      await tx.cateringEnquiry.update({ where: { tenantId_id: { tenantId, id: enquiryId } }, data: { status: 'contacted' } });
      await tx.cateringEnquiryEvent.create({ data: { tenantId, enquiryId, status: 'contacted', note: `Made quote ${version}: ${pounds(price.totalPence)}.`, actorUserId: userId } });
      const changes = { version, totalPence: price.totalPence };
      await this.audit.record({ tenantId, actorUserId: userId, action: 'catering_enquiry.quoted', entityType: 'catering_enquiry', entityId: enquiryId, changes }, tx);
    });
  }

  async view(tenantSlug: string, token: string, db: Prisma.TransactionClient = this.prisma): Promise<PublicQuote> {
    const quote = await db.cateringQuote.findFirst({
      where: { token, tenant: { slug: tenantSlug } },
      include: {
        tenant: { select: { name: true } },
        enquiry: { select: { id: true, status: true, eventType: true, eventDate: true, venue: true, quotes: { select: { version: true }, orderBy: { version: 'desc' }, take: 1 } } },
      },
    });
    if (!quote) throw ApiError.notFound('Quote');
    const { enquiry } = quote;
    const state = quoteState(quote, enquiry.quotes[0].version, enquiry.status, await this.today(quote.tenantId, db));
    return {
      state,
      business: quote.tenant.name,
      reference: orderReference(enquiry.id),
      quote:
        state === 'replaced' || state === 'closed'
          ? null
          : {
              ...toPrice(quote),
              version: quote.version,
              eventType: enquiry.eventType,
              eventDate: day(enquiry.eventDate),
              venue: enquiry.venue,
              message: quote.message,
              validUntil: day(quote.validUntil),
            },
    };
  }

  /** Giving the same answer twice is fine; changing it isn't. */
  async answer(tenantSlug: string, token: string, { answer }: Answer): Promise<PublicQuote> {
    const found = await this.prisma.cateringQuote.findFirst({ where: { token, tenant: { slug: tenantSlug } }, select: { id: true, tenantId: true, enquiryId: true } });
    if (!found) throw ApiError.notFound('Quote');
    const { id, tenantId, enquiryId } = found;
    return this.prisma.$transaction(async (tx) => {
      // The same lock as for a new quote, so an old price can't be accepted while a new one is made.
      await this.locked(tx, tenantId, enquiryId);
      const { state, quote } = await this.view(tenantSlug, token, tx);
      if (state !== answer) {
        if (state !== 'open' || !quote) throw ApiError.conflict('This quote can’t be answered any more.');
        const status = answer === 'accepted' ? 'won' : 'contacted';
        await tx.cateringQuote.update({ where: { id, tenantId }, data: { answer, answeredAt: this.clock.now() } });
        await tx.cateringEnquiry.update({ where: { tenantId_id: { tenantId, id: enquiryId } }, data: { status } });
        const note = `${answer === 'accepted' ? 'Accepted' : 'Declined'} quote ${quote.version}: ${pounds(quote.totalPence)}.`;
        await tx.cateringEnquiryEvent.create({ data: { tenantId, enquiryId, status, note } });
      }
      return this.view(tenantSlug, token, tx);
    });
  }

  private async locked(tx: Prisma.TransactionClient, tenantId: string, enquiryId: string) {
    await tx.$queryRaw`SELECT 1 FROM catering_enquiries WHERE tenant_id = ${tenantId}::uuid AND id = ${enquiryId}::uuid FOR UPDATE`;
    const enquiry = await tx.cateringEnquiry.findFirst({
      where: { tenantId, id: enquiryId },
      select: { status: true, eventDate: true, quotes: { select: { version: true, answer: true }, orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!enquiry) throw ApiError.notFound('Enquiry');
    return enquiry;
  }

  private async price(tenantId: string, { guests, packageId, extraIds }: QuoteChoice, db: Prisma.TransactionClient): Promise<QuotePrice> {
    const items = new Map((await db.cateringItem.findMany({ where: { tenantId, isActive: true, id: { in: [packageId, ...extraIds] } } })).map((i) => [i.id, i]));
    const food = items.get(packageId);
    if (food?.kind !== 'package') throw invalid('packageId', 'Choose a package.');
    if (guests < food.minGuests) throw invalid('guests', `${food.name} is for ${food.minGuests} guests or more.`);
    const extras = extraIds.map((id) => items.get(id)).filter((i) => i !== undefined && i.kind !== 'package');
    if (extras.length < extraIds.length) throw invalid('extraIds', 'One of the extras isn’t offered any more.');
    const price = priceQuote(guests, [food, ...extras.filter((i) => i !== undefined)], await this.menu.settings(tenantId, db));
    if (price.totalPence > MAX_TOTAL) throw invalid('guests', 'This is too much for one quote.');
    return price;
  }
}
