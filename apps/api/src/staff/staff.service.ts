import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { hashPassword, temporaryPassword } from '../auth/password.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateStaff, IssuedPassword, StaffAccount, UpdateStaff } from './staff.schemas.js';

const staffSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  locations: { select: { locationId: true }, orderBy: { locationId: 'asc' } },
} as const satisfies Prisma.StaffUserSelect;

const toAccount = ({ locations, ...staff }: Prisma.StaffUserGetPayload<{ select: typeof staffSelect }>): StaffAccount => ({
  ...staff,
  locationIds: locations.map((l) => l.locationId),
});

/** Staff accounts, their role and their kitchens (ADR 0009). Accounts are switched off, never deleted: the history names them. */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string): Promise<StaffAccount[]> {
    const rows = await this.prisma.staffUser.findMany({ where: { tenantId }, select: staffSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
    return rows.map(toAccount);
  }

  async get(tenantId: string, staffId: string, db: Prisma.TransactionClient = this.prisma): Promise<StaffAccount> {
    const row = await db.staffUser.findFirst({ where: { tenantId, id: staffId }, select: staffSelect });
    if (!row) throw ApiError.notFound('Staff account');
    return toAccount(row);
  }

  async create(auth: AuthContext, { name, email, role, locationIds }: CreateStaff): Promise<IssuedPassword> {
    const { tenantId } = auth;
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const staff = await withWriteErrors(
      () =>
        this.asAdmin(auth, async (tx) => {
          const { id } = await tx.staffUser.create({
            data: { tenantId, name, email, role, passwordHash, mustChangePassword: true },
            select: { id: true },
          });
          const kitchens = await this.setKitchens(tx, tenantId, id, role === 'admin' ? [] : locationIds);
          await this.record(tx, auth, 'staff.created', id, { role, locationIds: kitchens });
          return this.get(tenantId, id, tx);
        }),
      { notFound: 'Staff account', conflict: 'This email already has an account.' },
    );
    return { staff, temporaryPassword: password };
  }

  async update(auth: AuthContext, staffId: string, { name, role, isActive, locationIds }: UpdateStaff): Promise<StaffAccount> {
    const { tenantId } = auth;
    return this.asAdmin(auth, async (tx) => {
      const before = await this.get(tenantId, staffId, tx);
      if (staffId === auth.userId && (role !== 'admin' || !isActive)) {
        throw ApiError.conflict('You can’t remove your own admin access. Ask another admin.');
      }
      await tx.staffUser.update({ where: { tenantId_id: { tenantId, id: staffId } }, data: { name, role, isActive } });
      const kitchens = await this.setKitchens(tx, tenantId, staffId, role === 'admin' ? [] : locationIds);
      // Otherwise an old session would work again once the account is switched back on.
      if (!isActive) await tx.staffSession.deleteMany({ where: { tenantId, userId: staffId } });
      // The names themselves stay out of the append-only log.
      await this.record(tx, auth, 'staff.updated', staffId, { role, isActive, locationIds: kitchens, nameChanged: name !== before.name });
      return this.get(tenantId, staffId, tx);
    });
  }

  async resetPassword(auth: AuthContext, staffId: string): Promise<IssuedPassword> {
    const { tenantId } = auth;
    if (staffId === auth.userId) throw ApiError.conflict('To change your own password, use “Change password”.');
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const staff = await this.asAdmin(auth, async (tx) => {
      const { count } = await tx.staffUser.updateMany({ where: { tenantId, id: staffId }, data: { passwordHash, mustChangePassword: true } });
      if (count === 0) throw ApiError.notFound('Staff account');
      await tx.staffSession.deleteMany({ where: { tenantId, userId: staffId } });
      await this.record(tx, auth, 'staff.password_reset', staffId);
      return this.get(tenantId, staffId, tx);
    });
    return { staff, temporaryPassword: password };
  }

  /**
   * One account change at a time per tenant, by someone who is still an admin when it is their turn.
   * So two admins removing each other at the same moment can't leave the business without one.
   */
  private asAdmin<T>({ tenantId, userId }: AuthContext, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid FOR NO KEY UPDATE`;
      const stillAdmin = await tx.staffUser.count({ where: { tenantId, id: userId, role: 'admin', isActive: true } });
      if (stillAdmin === 0) throw new ApiError(HttpStatus.FORBIDDEN, 'forbidden', 'Your role does not allow this.');
      return work(tx);
    });
  }

  private async setKitchens(tx: Prisma.TransactionClient, tenantId: string, userId: string, locationIds: string[]): Promise<string[]> {
    const found = await tx.location.count({ where: { tenantId, id: { in: locationIds } } });
    if (found !== locationIds.length) throw ApiError.notFound('Location');
    await tx.staffLocation.deleteMany({ where: { tenantId, userId } });
    await tx.staffLocation.createMany({ data: locationIds.map((locationId) => ({ tenantId, userId, locationId })) });
    return locationIds;
  }

  private record(tx: Prisma.TransactionClient, auth: AuthContext, action: string, entityId: string, changes?: Prisma.InputJsonObject) {
    return this.audit.record({ tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType: 'staff_user', entityId, changes }, tx);
  }
}
