import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { instantAt, localTime } from '../collection/collection-slots.js';
import { toMinute } from '../collection/collection.schemas.js';
import { ApiError } from '../common/api-error.js';
import { Clock } from '../common/clock.js';
import { DiscountsService } from '../discounts/discounts.service.js';
import { termsText } from '../discounts/discount-terms.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CampaignInput, CampaignSummary, CampaignView, Release } from './campaigns.schemas.js';
import { invalid } from './marketing.schemas.js';
import { fill, firstName, stopLine, uses, wordsProblem } from './message-text.js';

const DAY = 86_400_000;
/** Written in groups, so thousands of customers never make one long transaction. */
export const BATCH = 500;
/** The server was off at the time: a little late is fine, but nobody wants a Christmas offer on the 27th. */
export const LATE_HOURS = 6;
const SHOWN = 100;

type Db = Prisma.TransactionClient;
type Shop = { tenantId: string; business: string; timeZone: string };
type Row = Prisma.CampaignGetPayload<{ select: typeof select }>;
const select = { id: true, status: true, subject: true, text: true, discountId: true, sendAt: true, recipients: true, discount: { select: { code: true } } } as const satisfies Prisma.CampaignSelect;
const toSummary = (r: Row): CampaignSummary => ({ id: r.id, subject: r.subject, status: r.status, sendAt: r.sendAt?.toISOString() ?? null, recipients: r.recipients, code: r.discount?.code ?? null });

/**
 * Offers that an admin releases to everyone who said yes (ADR 0038): a draft, then planned or at once.
 * Like the automatic messages they are written and kept, not sent (ADR 0029).
 */
@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discounts: DiscountsService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async list(tenantId: string): Promise<CampaignSummary[]> {
    return (await this.prisma.campaign.findMany({ where: { tenantId }, orderBy: { id: 'desc' }, take: SHOWN, select })).map(toSummary);
  }

  async get(tenantId: string, id: string): Promise<CampaignView> {
    const row = await this.prisma.campaign.findFirst({ where: { tenantId, id }, select });
    if (!row) throw ApiError.notFound('Offer');
    const shop = await this.shop(tenantId, this.prisma);
    const { terms, problem } = await this.code(shop, row.discountId, row.sendAt ?? this.clock.now(), this.prisma);
    const discount = row.discountId ? await this.discounts.get(tenantId, row.discountId) : null;
    const open = row.status === 'draft' || row.status === 'scheduled';
    return {
      ...toSummary(row),
      text: row.text,
      discountId: row.discountId,
      people: await this.people(tenantId),
      problem: open ? problem : null,
      example: this.words(shop, row, 'Sam', terms),
      used: discount && { orders: discount.timesUsed, givenPence: discount.givenPence },
    };
  }

  async create({ tenantId, userId }: AuthContext, input: CampaignInput): Promise<CampaignView> {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.check(tenantId, input, tx);
      const row = await tx.campaign.create({ data: { tenantId, ...input }, select: { id: true } });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'campaign.created', entityType: 'campaign', entityId: row.id, changes: { subject: input.subject, text: input.text } }, tx);
      return row.id;
    });
    return this.get(tenantId, id);
  }

  async update({ tenantId, userId }: AuthContext, id: string, input: CampaignInput): Promise<CampaignView> {
    await this.prisma.$transaction(async (tx) => {
      const { status } = await this.lock(tx, tenantId, id);
      if (status !== 'draft') throw ApiError.conflict(status === 'scheduled' ? 'This offer is planned. Stop it first, then change it.' : 'This offer has gone out, so it can’t change any more.');
      await this.check(tenantId, input, tx);
      await tx.campaign.update({ where: { tenantId_id: { tenantId, id } }, data: input });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'campaign.updated', entityType: 'campaign', entityId: id, changes: { subject: input.subject, text: input.text } }, tx);
    });
    return this.get(tenantId, id);
  }

  /** Plans it, or prepares it at once. Pressing twice changes nothing: everyone gets it once. */
  async release({ tenantId, userId }: AuthContext, id: string, { at }: Release): Promise<CampaignView> {
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const { status, discountId } = await this.lock(tx, tenantId, id);
      if (status !== 'draft') throw ApiError.conflict('This offer was already released.');
      const shop = await this.shop(tenantId, tx);
      const instant = at ? instantAt(at.day, toMinute(at.time), shop.timeZone) : now;
      if (at && instant === null) throw invalid('at.time', 'The clocks skip this time. Choose another one.');
      const sendAt = instant ?? now;
      if (at && sendAt <= now) throw invalid('at.time', 'This time has passed.');
      if (sendAt.getTime() > now.getTime() + 366 * DAY) throw invalid('at.day', 'Choose a day within a year.');
      if ((await this.code(shop, discountId, sendAt, tx)).problem) throw ApiError.conflict('The discount code doesn’t work on that day. Check it under Discounts first.');
      const { email, sms } = await this.people(tenantId, tx);
      if (email + sms === 0) throw ApiError.conflict('Nobody has said yes to offers yet, so there is nobody to send this to.');
      await tx.campaign.update({ where: { tenantId_id: { tenantId, id } }, data: { status: 'scheduled', sendAt } });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'campaign.released', entityType: 'campaign', entityId: id, changes: { goesOut: at ? `${at.day} ${at.time}` : 'Now' } }, tx);
    });
    if (!at) await this.prepare(tenantId, id);
    return this.get(tenantId, id);
  }

  /** Before it goes: back to a draft. While it goes: nobody else gets it. */
  async stop({ tenantId, userId }: AuthContext, id: string): Promise<CampaignView> {
    await this.prisma.$transaction(async (tx) => {
      const { status } = await this.lock(tx, tenantId, id);
      if (status === 'draft' || status === 'stopped') return; // a double tap
      if (status === 'done') throw ApiError.conflict('This offer has already gone to everyone.');
      const recipients = await this.reached(tenantId, id, tx);
      await tx.campaign.update({ where: { tenantId_id: { tenantId, id } }, data: recipients > 0 ? { status: 'stopped', recipients } : { status: 'draft', sendAt: null } });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'campaign.stopped', entityType: 'campaign', entityId: id }, tx);
    });
    return this.get(tenantId, id);
  }

  /** What is due in every shop. The timer asks each minute; the answer names the shop, and each is then done on its own. */
  due(): Promise<{ tenantId: string; id: string }[]> {
    return this.prisma.campaign.findMany({ where: { status: 'scheduled', sendAt: { lte: this.clock.now() } }, orderBy: { sendAt: 'asc' }, select: { tenantId: true, id: true } });
  }

  /**
   * Writes the message of everyone who says yes at this moment. It goes in groups, each complete in itself: after a crash the next
   * run goes on where it stopped, and the database refuses a second message to the same person.
   */
  async prepare(tenantId: string, id: string): Promise<void> {
    while (await this.prisma.$transaction((tx) => this.prepareSome(tx, tenantId, id), { timeout: 30_000 }));
  }

  /** true = there may be more. */
  private async prepareSome(tx: Db, tenantId: string, id: string): Promise<boolean> {
    const row = await this.lock(tx, tenantId, id);
    const now = this.clock.now();
    if (row.status !== 'scheduled' || !row.sendAt || row.sendAt > now) return false; // stopped in the meantime
    const shop = await this.shop(tenantId, tx);
    const { terms, problem } = await this.code(shop, row.discountId, now, tx);
    const tooLate = now.getTime() - row.sendAt.getTime() > LATE_HOURS * 3_600_000;
    if (problem || tooLate) {
      // Never a promise that doesn't hold. An admin has to look at it again.
      const recipients = await this.reached(tenantId, id, tx);
      await tx.campaign.update({ where: { tenantId_id: { tenantId, id } }, data: recipients > 0 ? { status: 'stopped', recipients } : { status: 'draft', sendAt: null } });
      return false;
    }
    const people = await tx.$queryRaw<{ id: string; name: string; byEmail: boolean }[]>`
      SELECT c.id, c.name, c.offers_email AS "byEmail" FROM customers c
      WHERE c.tenant_id = ${tenantId}::uuid AND (c.offers_email OR (c.offers_sms AND c.phone IS NOT NULL))
        AND NOT EXISTS (SELECT 1 FROM marketing_messages m WHERE m.tenant_id = c.tenant_id AND m.customer_id = c.id AND m.kind = 'offer' AND m.occasion = ${id})
      ORDER BY c.id LIMIT ${BATCH}`;
    const data = people.map(({ id: customerId, name, byEmail }) => {
      const { subject, body } = this.words(shop, row, firstName(name), terms);
      return { tenantId, customerId, kind: 'offer' as const, occasion: id, createdAt: now, channel: byEmail ? ('email' as const) : ('sms' as const), subject: byEmail ? subject : null, body };
    });
    await tx.marketingMessage.createMany({ data, skipDuplicates: true });
    if (people.length === BATCH) return true;
    await tx.campaign.update({ where: { tenantId_id: { tenantId, id } }, data: { status: 'done', recipients: await this.reached(tenantId, id, tx) } });
    return false;
  }

  private async lock(tx: Db, tenantId: string, id: string) {
    await tx.$queryRaw`SELECT 1 FROM campaigns WHERE tenant_id = ${tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`;
    const row = await tx.campaign.findFirst({ where: { tenantId, id }, select });
    if (!row) throw ApiError.notFound('Offer');
    return row;
  }

  private reached = (tenantId: string, id: string, db: Db) => db.marketingMessage.count({ where: { tenantId, kind: 'offer', occasion: id } });

  private async people(tenantId: string, db: Db = this.prisma): Promise<CampaignView['people']> {
    return {
      email: await db.customer.count({ where: { tenantId, offersEmail: true } }),
      sms: await db.customer.count({ where: { tenantId, offersEmail: false, offersSms: true, phone: { not: null } } }),
    };
  }

  private async shop(tenantId: string, db: Db): Promise<Shop> {
    const { name } = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } });
    const kitchen = await db.location.findFirst({ where: { tenantId }, orderBy: { id: 'asc' }, select: { timeZone: true } });
    return { tenantId, business: name, timeZone: kitchen?.timeZone ?? 'Europe/London' };
  }

  private async check(tenantId: string, input: CampaignInput, db: Db): Promise<void> {
    for (const field of ['subject', 'text'] as const) {
      const problem = wordsProblem('offer', input[field]);
      if (problem) throw invalid(field, problem);
      if (uses(input[field], 'code') && !input.discountId) throw invalid('discountId', 'Choose the discount code that {code} stands for.');
    }
    // Of this shop only: another shop's code looks like one that doesn't exist.
    if (input.discountId && (await db.discount.count({ where: { tenantId, id: input.discountId } })) === 0) throw invalid('discountId', 'This discount code doesn’t exist.');
  }

  /** The code on the day the message goes. One that starts later is fine: the message says from when. */
  private async code({ tenantId, timeZone }: Shop, discountId: string | null, at: Date, db: Db): Promise<{ terms: { code: string; text: string } | null; problem: CampaignView['problem'] }> {
    if (!discountId) return { terms: null, problem: null };
    const day = localTime(at, timeZone).date;
    const { terms, usable } = await this.discounts.onDay(tenantId, discountId, day, db);
    return { terms: { code: terms.code, text: termsText(terms, day) }, problem: usable ? null : 'code_not_active' };
  }

  private words({ business }: Shop, { subject, text }: { subject: string; text: string }, name: string, terms: { code: string; text: string } | null) {
    const values = { name, business, code: terms?.code ?? '', percent: '' };
    return { subject: fill(subject, values), body: [fill(text, values), terms?.text, stopLine(business)].filter(Boolean).join('\n\n') };
  }
}
