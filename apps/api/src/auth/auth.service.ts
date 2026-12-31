import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthContext, StaffUserDto } from './auth.types.js';
import { LoginThrottle } from './login-throttle.js';
import { hashPassword, verifyPassword } from './password.js';
import { hashSessionToken, newSessionToken } from './session-token.js';

export const SESSION_HOURS = 12;

export interface SignInResult {
  token: string;
  expiresAt: Date;
  user: StaffUserDto & { mustChangePassword: boolean };
}

export interface MeDto {
  user: StaffUserDto & { mustChangePassword: boolean };
  tenant: { id: string; name: string };
  /** What a brand manager looks after; null for everyone else. */
  looksAfter: { kitchen: { id: string; name: string }; brand: { id: string; name: string } } | null;
}

const INVALID = () =>
  new ApiError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'Email or password is incorrect.');

const invalidField = (path: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, 'validation_failed', 'Some values are not valid.', [{ path, message }]);

const looksAfterSelect = { brand: { select: { id: true, name: true } }, locations: { select: { location: { select: { id: true, name: true } } }, take: 1 } } as const;

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

@Injectable()
export class AuthService {
  /** Checked when the email is unknown, so unknown and known emails take the same time. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly throttle: LoginThrottle,
    private readonly audit: AuditService,
  ) {}

  async signIn(rawEmail: string, password: string): Promise<SignInResult> {
    const email = normaliseEmail(rawEmail);
    const waitMs = this.throttle.retryAfterMs(email);
    if (waitMs > 0) {
      const minutes = Math.ceil(waitMs / 60_000);
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'too_many_attempts',
        `Too many failed sign-ins. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      );
    }

    const user = await this.prisma.staffUser.findUnique({
      where: { email },
      select: { id: true, tenantId: true, name: true, email: true, role: true, isActive: true, passwordHash: true, mustChangePassword: true },
    });
    this.dummyHash ??= hashPassword('not-a-real-password');
    const matches = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));
    if (!user || !matches || !user.isActive) {
      this.throttle.recordFailure(email);
      throw INVALID();
    }
    this.throttle.recordSuccess(email);

    const token = newSessionToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_HOURS * 3_600_000);
    await this.prisma.$transaction(async (tx) => {
      await tx.staffSession.deleteMany({ where: { tenantId: user.tenantId, userId: user.id, expiresAt: { lte: now } } });
      const session = await tx.staffSession.create({
        data: { tenantId: user.tenantId, userId: user.id, tokenHash: hashSessionToken(token), expiresAt },
        select: { id: true },
      });
      await this.audit.record(
        { tenantId: user.tenantId, actorUserId: user.id, action: 'auth.sign_in', entityType: 'staff_session', entityId: session.id },
        tx,
      );
    });
    return { token, expiresAt, user: { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword } };
  }

  /** The session behind a token, or null if unknown, expired or the account is deactivated. */
  async resolveSession(token: string): Promise<AuthContext | null> {
    const session = await this.prisma.staffSession.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      select: { id: true, tenantId: true, expiresAt: true, user: { select: { id: true, role: true, brandId: true, isActive: true, mustChangePassword: true, locations: { select: { locationId: true } } } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;
    const { id, role, brandId, mustChangePassword, locations } = session.user;
    return {
      sessionId: session.id,
      tenantId: session.tenantId,
      userId: id,
      role,
      locationIds: role === 'admin' ? null : locations.map((l) => l.locationId),
      brandId,
      mustChangePassword,
    };
  }

  async signOut(auth: AuthContext): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.staffSession.deleteMany({ where: { tenantId: auth.tenantId, id: auth.sessionId } });
      await this.audit.record(
        { tenantId: auth.tenantId, actorUserId: auth.userId, action: 'auth.sign_out', entityType: 'staff_session', entityId: auth.sessionId },
        tx,
      );
    });
  }

  /** Someone's own password. Signs them out everywhere else. */
  async changePassword(auth: AuthContext, currentPassword: string, newPassword: string): Promise<void> {
    const { tenantId, userId } = auth;
    const key = `change-password:${userId}`;
    if (this.throttle.retryAfterMs(key) > 0) {
      throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, 'too_many_attempts', 'Too many wrong passwords. Try again in 15 minutes.');
    }
    const user = await this.prisma.staffUser.findFirstOrThrow({ where: { tenantId, id: userId }, select: { passwordHash: true } });
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      this.throttle.recordFailure(key);
      throw invalidField('currentPassword', 'That isn’t your current password.');
    }
    this.throttle.recordSuccess(key);
    if (newPassword === currentPassword) throw invalidField('newPassword', 'Choose a password you haven’t just used.');

    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      // Only if the password is still the one just checked: an admin's reset in the meantime wins.
      const { count } = await tx.staffUser.updateMany({
        where: { tenantId, id: userId, passwordHash: user.passwordHash },
        data: { passwordHash, mustChangePassword: false },
      });
      if (count === 0) throw ApiError.conflict('Your password was changed in the meantime. Sign in again.');
      await tx.staffSession.deleteMany({ where: { tenantId, userId, id: { not: auth.sessionId } } });
      await this.audit.record({ tenantId, actorUserId: userId, action: 'auth.password_changed', entityType: 'staff_user', entityId: userId }, tx);
    });
  }

  async me(auth: AuthContext): Promise<MeDto> {
    const user = await this.prisma.staffUser.findFirstOrThrow({
      where: { tenantId: auth.tenantId, id: auth.userId },
      select: { id: true, name: true, email: true, role: true, mustChangePassword: true, ...looksAfterSelect, tenant: { select: { id: true, name: true } } },
    });
    const { tenant, brand, locations: [first], ...rest } = user;
    return { user: rest, tenant, looksAfter: brand && first ? { kitchen: first.location, brand } : null };
  }
}
