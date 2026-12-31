import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { hashPassword, temporaryPassword } from '../auth/password.js';
import { ApiError, withWriteErrors } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { StaffRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateStaff, IssuedPassword, StaffAccount, UpdateStaff } from './staff.schemas.js';

const staffSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  brand: { select: { id: true, name: true } },
  locations: { select: { locationId: true }, orderBy: { locationId: 'asc' } },
} as const satisfies Prisma.StaffUserSelect;

/** Whose accounts someone may see: null = everyone's (admins), else those in these kitchens (managers). */
type Scope = string[] | null;
/** Managers hire for their kitchens. Only an admin makes managers and admins. */
const MANAGED_ROLES: StaffRole[] = ['brand_manager', 'kitchen', 'driver'];

const forbidden = (message: string) => new ApiError(HttpStatus.FORBIDDEN, 'forbidden', message);
const mayGive = (scope: Scope, role: StaffRole) => {
  if (scope && !MANAGED_ROLES.includes(role)) throw forbidden('Only an admin can give this role.');
};

const toAccount = ({ locations, ...staff }: Prisma.StaffUserGetPayload<{ select: typeof staffSelect }>, scope: Scope): StaffAccount => {
  const ids = locations.map((l) => l.locationId);
  const own = scope ? ids.filter((id) => scope.includes(id)) : ids;
  return { ...staff, locationIds: own, canChange: own.length === ids.length };
};

/** Staff accounts, their role and their kitchens (ADR 0009, 0043). Accounts are switched off, never deleted: the history names them. */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list({ tenantId, locationIds: scope }: AuthContext): Promise<StaffAccount[]> {
    const rows = await this.prisma.staffUser.findMany({ where: this.visible(tenantId, scope), select: staffSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
    return rows.map((row) => toAccount(row, scope));
  }

  get({ tenantId, locationIds }: AuthContext, staffId: string): Promise<StaffAccount> {
    return this.find(this.prisma, tenantId, locationIds, staffId);
  }

  async create(auth: AuthContext, { name, email, role, locationIds, brandId }: CreateStaff): Promise<IssuedPassword> {
    const { tenantId } = auth;
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const staff = await withWriteErrors(
      () =>
        this.change(auth, async (tx, scope) => {
          mayGive(scope, role);
          const brand = role === 'brand_manager' ? await this.brandAt(tx, tenantId, scope, brandId, locationIds) : null;
          const { id } = await tx.staffUser.create({
            data: { tenantId, name, email, role, brandId: brand?.id ?? null, passwordHash, mustChangePassword: true },
            select: { id: true },
          });
          const kitchens = await this.setKitchens(tx, tenantId, scope, id, role === 'admin' ? [] : locationIds);
          await this.record(tx, auth, 'staff.created', id, { role, locationIds: kitchens, ...(brand && { brand: brand.name }) });
          return this.find(tx, tenantId, scope, id);
        }),
      { notFound: 'Staff account', conflict: 'This email already has an account.' },
    );
    return { staff, temporaryPassword: password };
  }

  async update(auth: AuthContext, staffId: string, { name, role, isActive, locationIds, brandId }: UpdateStaff): Promise<StaffAccount> {
    const { tenantId } = auth;
    return this.change(auth, async (tx, scope) => {
      const before = await this.changeable(tx, tenantId, scope, staffId);
      if (staffId === auth.userId && (role !== 'admin' || !isActive)) {
        throw ApiError.conflict('You can’t remove your own admin access. Ask another admin.');
      }
      mayGive(scope, role);
      const brand = role === 'brand_manager' ? await this.brandAt(tx, tenantId, scope, brandId, locationIds) : null;
      await tx.staffUser.update({ where: { tenantId_id: { tenantId, id: staffId } }, data: { name, role, brandId: brand?.id ?? null, isActive } });
      const kitchens = await this.setKitchens(tx, tenantId, scope, staffId, role === 'admin' ? [] : locationIds);
      // Otherwise an old session would work again once the account is switched back on.
      if (!isActive) await tx.staffSession.deleteMany({ where: { tenantId, userId: staffId } });
      // The names themselves stay out of the append-only log.
      await this.record(tx, auth, 'staff.updated', staffId, { role, isActive, locationIds: kitchens, ...(brand && { brand: brand.name }), nameChanged: name !== before.name });
      return this.find(tx, tenantId, scope, staffId);
    });
  }

  async resetPassword(auth: AuthContext, staffId: string): Promise<IssuedPassword> {
    const { tenantId } = auth;
    if (staffId === auth.userId) throw ApiError.conflict('To change your own password, use “Change password”.');
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const staff = await this.change(auth, async (tx, scope) => {
      await this.changeable(tx, tenantId, scope, staffId);
      await tx.staffUser.update({ where: { tenantId_id: { tenantId, id: staffId } }, data: { passwordHash, mustChangePassword: true } });
      await tx.staffSession.deleteMany({ where: { tenantId, userId: staffId } });
      await this.record(tx, auth, 'staff.password_reset', staffId);
      return this.find(tx, tenantId, scope, staffId);
    });
    return { staff, temporaryPassword: password };
  }

  private visible(tenantId: string, scope: Scope): Prisma.StaffUserWhereInput {
    return { tenantId, ...(scope && { role: { in: MANAGED_ROLES }, locations: { some: { tenantId, locationId: { in: scope } } } }) };
  }

  /** Someone you may not see gets the same answer as someone who doesn't exist. */
  private async find(db: Prisma.TransactionClient, tenantId: string, scope: Scope, staffId: string): Promise<StaffAccount> {
    const row = await db.staffUser.findFirst({ where: { ...this.visible(tenantId, scope), id: staffId }, select: staffSelect });
    if (!row) throw ApiError.notFound('Staff account');
    return toAccount(row, scope);
  }

  /** A manager can't change, or take over by a password reset, an account that also opens somebody else's kitchen. */
  private async changeable(tx: Prisma.TransactionClient, tenantId: string, scope: Scope, staffId: string): Promise<StaffAccount> {
    const staff = await this.find(tx, tenantId, scope, staffId);
    if (!staff.canChange) throw forbidden('They also work in another kitchen. Ask an admin to change this account.');
    return staff;
  }

  /**
   * One account change at a time per tenant, by someone who is still an admin or manager when it is their turn,
   * and with the kitchens they have then. So two admins removing each other can't leave the business without one.
   */
  private change<T>({ tenantId, userId }: AuthContext, work: (tx: Prisma.TransactionClient, scope: Scope) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid FOR NO KEY UPDATE`;
      const me = await tx.staffUser.findFirst({
        where: { tenantId, id: userId, role: { in: ['admin', 'manager'] }, isActive: true },
        select: { role: true, locations: { select: { locationId: true } } },
      });
      if (!me) throw forbidden('Your role does not allow this.');
      return work(tx, me.role === 'admin' ? null : me.locations.map((l) => l.locationId));
    });
  }

  private async setKitchens(tx: Prisma.TransactionClient, tenantId: string, scope: Scope, userId: string, locationIds: string[]): Promise<string[]> {
    if (scope && locationIds.some((id) => !scope.includes(id))) throw ApiError.notFound('Location');
    const found = await tx.location.count({ where: { tenantId, id: { in: locationIds } } });
    if (found !== locationIds.length) throw ApiError.notFound('Location');
    await tx.staffLocation.deleteMany({ where: { tenantId, userId } });
    await tx.staffLocation.createMany({ data: locationIds.map((locationId) => ({ tenantId, userId, locationId })) });
    return locationIds;
  }

  /** The brand of a brand manager has to trade at their kitchen. A kitchen that isn't yours has no brands for you. */
  private async brandAt(tx: Prisma.TransactionClient, tenantId: string, scope: Scope, brandId: string | null, locationIds: string[]) {
    const [locationId] = locationIds;
    const link =
      brandId && (!scope || scope.includes(locationId))
        ? await tx.brandLocation.findFirst({ where: { tenantId, brandId, locationId }, select: { brand: { select: { id: true, name: true } } } })
        : null;
    if (!link) throw ApiError.notFound('Brand in this kitchen');
    return link.brand;
  }

  private record(tx: Prisma.TransactionClient, auth: AuthContext, action: string, entityId: string, changes?: Prisma.InputJsonObject) {
    return this.audit.record({ tenantId: auth.tenantId, actorUserId: auth.userId, action, entityType: 'staff_user', entityId, changes }, tx);
  }
}
