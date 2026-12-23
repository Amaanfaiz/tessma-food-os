import { HttpStatus, Injectable } from '@nestjs/common';
import { normaliseEmail } from '../auth/auth.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { bearerToken, hashSessionToken, newSessionToken } from '../auth/session-token.js';
import { ApiError, prismaErrorCode } from '../common/api-error.js';
import { orderReference } from '../common/order-reference.js';
import { arrival } from '../delivery/delivery-times.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ConsentSource, OrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CustomerOrdersQuery, Details, Offers, SignUp } from './customers.schemas.js';
import { offerWording, setConsent, type OfferWording } from './offer-consent.js';

export const CUSTOMER_SESSION_DAYS = 30;

export interface CustomerContext {
  sessionId: string;
  tenantId: string;
  customerId: string;
}
export interface CustomerDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  birthday: { day: number; month: number } | null;
  /** May we send offers this way (ADR 0023)? */
  offers: { email: boolean; sms: boolean };
}
export interface CustomerSessionDto {
  token: string;
  expiresAt: string;
  customer: CustomerDto;
}
export interface CustomerOrdersPage {
  orders: {
    id: string;
    reference: string;
    status: OrderStatus;
    collectionAt: string;
    /** null = collected. */
    delivery: { from: string; until: string } | null;
    location: { slug: string; name: string; timeZone: string };
    lines: { name: string; quantity: number }[];
    totalPence: number;
    /** Theirs once they have the order. */
    pointsEarned: number;
    pointsUsed: number;
  }[];
  nextCursor: string | null;
}

const customerSelect = { id: true, name: true, email: true, phone: true, birthDay: true, birthMonth: true, offersEmail: true, offersSms: true } as const;
type Row = Prisma.CustomerGetPayload<{ select: typeof customerSelect }>;
const toDto = ({ birthDay, birthMonth, offersEmail, offersSms, ...rest }: Row): CustomerDto => ({
  ...rest,
  birthday: birthDay && birthMonth ? { day: birthDay, month: birthMonth } : null,
  offers: { email: offersEmail, sms: offersSms },
});

const invalidField = (path: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path, message }]);
const tooMany = () => new ApiError(HttpStatus.TOO_MANY_REQUESTS, 'too_many_attempts', 'Too many wrong passwords. Try again in 15 minutes.');

/** Customer accounts (ADR 0015). Passwords, tokens and throttling work as for staff (ADR 0003). */
@Injectable()
export class CustomersService {
  /** Checked when the email is unknown, so unknown and known emails take the same time. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly throttle: LoginThrottle,
  ) {}

  async signUp(tenantSlug: string, { name, email, password, offers }: SignUp): Promise<CustomerSessionDto> {
    const { id: tenantId, name: business } = await this.tenant(tenantSlug);
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({ data: { tenantId, name, email: normaliseEmail(email), passwordHash }, select: customerSelect });
        if (offers) await this.saveOffers(tx, { tenantId, customerId: customer.id }, business, offers, 'sign_up');
        const now = await tx.customer.findFirstOrThrow({ where: { tenantId, id: customer.id }, select: customerSelect });
        return this.startSession(tx, tenantId, now);
      });
    } catch (error) {
      if (prismaErrorCode(error) !== 'P2002') throw error;
      throw new ApiError(HttpStatus.CONFLICT, 'email_taken', 'There is already an account with this email.', [
        { path: 'email', message: 'There is already an account with this email. Sign in instead.' },
      ]);
    }
  }

  async signIn(tenantSlug: string, rawEmail: string, password: string): Promise<CustomerSessionDto> {
    const { id: tenantId } = await this.tenant(tenantSlug);
    const email = normaliseEmail(rawEmail);
    const key = `${tenantId}:${email}`;
    if (this.throttle.retryAfterMs(key) > 0) throw tooMany();

    const found = await this.prisma.customer.findUnique({
      where: { tenantId_email: { tenantId, email } },
      select: { ...customerSelect, passwordHash: true },
    });
    this.dummyHash ??= hashPassword('not-a-real-password');
    const matches = await verifyPassword(password, found?.passwordHash ?? (await this.dummyHash));
    if (!found || !matches) {
      this.throttle.recordFailure(key);
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'Email or password is incorrect.');
    }
    this.throttle.recordSuccess(key);
    const { passwordHash: _, ...customer } = found;
    return this.prisma.$transaction((tx) => this.startSession(tx, tenantId, customer));
  }

  /** Whose session this is, in this shop; null if unknown, expired or of another shop. */
  async resolve(tenantSlug: string, authorization: string | undefined): Promise<CustomerContext | null> {
    const token = bearerToken(authorization);
    if (!token) return null;
    const session = await this.prisma.customerSession.findFirst({
      where: { tokenHash: hashSessionToken(token), tenant: { slug: tenantSlug }, expiresAt: { gt: new Date() } },
      select: { id: true, tenantId: true, customerId: true },
    });
    return session && { sessionId: session.id, tenantId: session.tenantId, customerId: session.customerId };
  }

  async me({ tenantId, customerId }: CustomerContext): Promise<CustomerDto> {
    return toDto(await this.prisma.customer.findFirstOrThrow({ where: { tenantId, id: customerId }, select: customerSelect }));
  }

  async update({ tenantId, customerId }: CustomerContext, { name, phone, birthday }: Details): Promise<CustomerDto> {
    const customer = await this.prisma.customer.update({
      where: { tenantId_id: { tenantId, id: customerId } },
      data: { name, phone, birthDay: birthday?.day ?? null, birthMonth: birthday?.month ?? null },
      select: customerSelect,
    });
    return toDto(customer);
  }

  /** What to show next to the boxes. Public: people read it before they have an account. */
  async offerWording(tenantSlug: string): Promise<OfferWording> {
    return offerWording((await this.tenant(tenantSlug)).name);
  }

  async setOffers({ tenantId, customerId }: CustomerContext, offers: Offers): Promise<CustomerDto> {
    return this.prisma.$transaction(async (tx) => {
      const { name } = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } });
      await this.saveOffers(tx, { tenantId, customerId }, name, offers, 'account');
      return toDto(await tx.customer.findFirstOrThrow({ where: { tenantId, id: customerId }, select: customerSelect }));
    });
  }

  private async saveOffers(tx: Prisma.TransactionClient, customer: { tenantId: string; customerId: string }, business: string, offers: Offers, source: ConsentSource): Promise<void> {
    const wording = offerWording(business);
    // Saying no always works; saying yes only to words that they have read.
    if ((offers.email || offers.sms) && offers.version !== wording.version) {
      throw ApiError.conflict('The text about offers has changed. Read it again before you save.');
    }
    for (const channel of ['email', 'sms'] as const) {
      await setConsent(tx, customer, { channel, granted: offers[channel], wording: wording[channel], source });
    }
  }

  async orders({ tenantId, customerId }: CustomerContext, { cursor, limit }: CustomerOrdersQuery): Promise<CustomerOrdersPage> {
    const rows = await this.prisma.order.findMany({
      // Unpaid attempts never became an order. One the kitchen cancelled did: it has a reason.
      where: {
        tenantId,
        customerId,
        OR: [{ status: { notIn: ['pending_payment', 'cancelled'] } }, { cancelReason: { not: null } }],
        ...(cursor && { id: { lt: cursor } }),
      },
      orderBy: { id: 'desc' }, // ids are made in order of time
      take: limit + 1,
      select: {
        id: true,
        status: true,
        collectionAt: true,
        deliverFrom: true,
        deliverUntil: true,
        totalPence: true,
        pointsEarned: true,
        pointsUsed: true,
        location: { select: { slug: true, name: true, timeZone: true } },
        lines: { orderBy: { id: 'asc' }, select: { productName: true, quantity: true } },
      },
    });
    const page = rows.slice(0, limit);
    return {
      orders: page.map(({ collectionAt, deliverFrom, deliverUntil, lines, ...o }) => ({
        ...o,
        reference: orderReference(o.id),
        collectionAt: collectionAt.toISOString(),
        delivery: arrival({ deliverFrom, deliverUntil }),
        lines: lines.map((l) => ({ name: l.productName, quantity: l.quantity })),
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async signOut({ tenantId, sessionId }: CustomerContext): Promise<void> {
    await this.prisma.customerSession.deleteMany({ where: { tenantId, id: sessionId } });
  }

  async changePassword(customer: CustomerContext, currentPassword: string, newPassword: string): Promise<void> {
    const { tenantId, customerId, sessionId } = customer;
    const oldHash = await this.confirmPassword(customer, currentPassword, 'currentPassword');
    if (newPassword === currentPassword) throw invalidField('newPassword', 'Choose a password you haven’t just used.');
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.customer.updateMany({ where: { tenantId, id: customerId, passwordHash: oldHash }, data: { passwordHash } });
      if (count === 0) throw ApiError.conflict('Your password was changed in the meantime. Sign in again.');
      await tx.customerSession.deleteMany({ where: { tenantId, customerId, id: { not: sessionId } } });
    });
  }

  /** The orders stay, for the kitchen's records, but no longer belong to anyone's account. */
  async remove(customer: CustomerContext, password: string): Promise<void> {
    const { tenantId, customerId } = customer;
    await this.confirmPassword(customer, password, 'password');
    await this.prisma.$transaction([
      this.prisma.order.updateMany({ where: { tenantId, customerId }, data: { customerId: null } }),
      this.prisma.customer.deleteMany({ where: { tenantId, id: customerId } }), // sessions and permissions go with it
    ]);
  }

  private async confirmPassword({ tenantId, customerId }: CustomerContext, password: string, field: string): Promise<string> {
    const key = `confirm:${customerId}`;
    if (this.throttle.retryAfterMs(key) > 0) throw tooMany();
    const { passwordHash } = await this.prisma.customer.findFirstOrThrow({ where: { tenantId, id: customerId }, select: { passwordHash: true } });
    if (!(await verifyPassword(password, passwordHash))) {
      this.throttle.recordFailure(key);
      throw invalidField(field, 'That isn’t your current password.');
    }
    this.throttle.recordSuccess(key);
    return passwordHash;
  }

  private async tenant(slug: string): Promise<{ id: string; name: string }> {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug }, select: { id: true, name: true } });
    if (!tenant) throw ApiError.notFound('Kitchen');
    return tenant;
  }

  private async startSession(tx: Prisma.TransactionClient, tenantId: string, customer: Row): Promise<CustomerSessionDto> {
    const token = newSessionToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CUSTOMER_SESSION_DAYS * 86_400_000);
    await tx.customerSession.deleteMany({ where: { tenantId, customerId: customer.id, expiresAt: { lte: now } } });
    await tx.customerSession.create({ data: { tenantId, customerId: customer.id, tokenHash: hashSessionToken(token), expiresAt } });
    return { token, expiresAt: expiresAt.toISOString(), customer: toDto(customer) };
  }
}
