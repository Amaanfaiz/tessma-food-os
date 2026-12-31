import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hashPassword } from '../src/auth/password.js';
import type { StaffRole } from '../src/generated/prisma/enums.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

/** A tenant with one company, one location and the given brands, all with fresh ids. */
export async function createTenant(prisma: PrismaService, label: string, brandNames: string[]) {
  const suffix = randomUUID().slice(0, 8);
  const tenant = await prisma.tenant.create({ data: { slug: `${label}-${suffix}`, name: `${label} ${suffix}` } });
  const company = await prisma.company.create({
    data: { tenantId: tenant.id, name: `${label} Co`, legalName: `${label} Co Ltd (synthetic)` },
  });
  const location = await prisma.location.create({
    data: {
      tenantId: tenant.id,
      companyId: company.id,
      slug: 'main',
      name: `${label} Kitchen`,
      addressLine1: '1 Test Street',
      city: 'Testville',
      postcode: 'TE1 1ST',
    },
  });
  const brands = [];
  for (const name of brandNames) {
    const brand = await prisma.brand.create({
      data: { tenantId: tenant.id, companyId: company.id, slug: name.toLowerCase().replace(/\s+/g, '-'), name },
    });
    await prisma.brandLocation.create({ data: { tenantId: tenant.id, brandId: brand.id, locationId: location.id } });
    brands.push(brand);
  }
  return { tenant, company, location, brands };
}

export interface TestStaff {
  id: string;
  email: string;
  password: string;
}

/** A member of staff with a random password (synthetic, never reused). Kitchen staff and drivers get every kitchen the tenant has, unless told. */
export async function createStaff(prisma: PrismaService, tenantId: string, role: StaffRole, locationIds?: string[], brandId?: string): Promise<TestStaff> {
  const email = `${role}-${randomUUID().slice(0, 8)}@example.test`;
  const password = randomBytes(18).toString('base64url');
  const user = await prisma.staffUser.create({
    data: { tenantId, email, name: `Test ${role}`, role, brandId, passwordHash: await hashPassword(password) },
  });
  if (role !== 'admin') {
    const ids = locationIds ?? (await prisma.location.findMany({ where: { tenantId }, select: { id: true } })).map((l) => l.id);
    await prisma.staffLocation.createMany({ data: ids.map((locationId) => ({ tenantId, userId: user.id, locationId })) });
  }
  return { id: user.id, email, password };
}

export async function signIn(app: INestApplication<App>, staff: TestStaff): Promise<string> {
  const res = await request(app.getHttpServer()).post('/v1/auth/sign-in').send({ email: staff.email, password: staff.password });
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.token as string;
}

/** Removes everything a test tenant owns, children first. */
export async function deleteTenant(prisma: PrismaService, tenantId: string): Promise<void> {
  await prisma.auditEvent.deleteMany({ where: { tenantId } });
  await prisma.payment.deleteMany({ where: { tenantId } });
  await prisma.order.deleteMany({ where: { tenantId } }); // lines and status events go with it
  await prisma.tableBill.deleteMany({ where: { tenantId } });
  await prisma.diningTable.deleteMany({ where: { tenantId } });
  await prisma.customer.deleteMany({ where: { tenantId } }); // sessions go with it
  await prisma.marketingRule.deleteMany({ where: { tenantId } });
  await prisma.campaign.deleteMany({ where: { tenantId } });
  await prisma.discount.deleteMany({ where: { tenantId } });
  await prisma.cateringEnquiry.deleteMany({ where: { tenantId } }); // its events and quotes go with it
  await prisma.cateringItem.deleteMany({ where: { tenantId } });
  await prisma.station.deleteMany({ where: { tenantId } }); // category routes go with it
  await prisma.kitchenPrice.deleteMany({ where: { tenantId } });
  await prisma.staffSession.deleteMany({ where: { tenantId } });
  await prisma.staffUser.deleteMany({ where: { tenantId } });
  await prisma.openingHours.deleteMany({ where: { tenantId } });
  await prisma.productModifierGroup.deleteMany({ where: { tenantId } });
  await prisma.product.deleteMany({ where: { tenantId } });
  await prisma.modifier.deleteMany({ where: { tenantId } });
  await prisma.modifierGroup.deleteMany({ where: { tenantId } });
  await prisma.category.deleteMany({ where: { tenantId } });
  await prisma.taxRate.deleteMany({ where: { tenantId } });
  await prisma.brandLocation.deleteMany({ where: { tenantId } });
  await prisma.brand.deleteMany({ where: { tenantId } });
  await prisma.location.deleteMany({ where: { tenantId } });
  await prisma.company.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
}
