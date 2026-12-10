/**
 * Synthetic demo data: one tenant, one company, the multi-brand kitchen and its four brands.
 * Fixed ids so the web app (.env TENANT_ID) and docs can refer to them. Safe to run repeatedly:
 * it upserts, so existing rows are updated rather than duplicated. Menus arrive on Day 5.
 */
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (see .env.example).');
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
  throw new Error(`Refusing to seed a non-local database (${host}).`);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

export const SEED = {
  tenantId: '00000000-0000-7000-8000-000000000001',
  companyId: '00000000-0000-7000-8000-000000000101',
  locationId: '00000000-0000-7000-8000-000000000201',
};

const BRANDS = [
  { id: '00000000-0000-7000-8000-000000000301', slug: 'bunmob', name: 'BUNMOB', description: 'Smash burgers and loaded fries.', primaryColor: '#b3261e' },
  { id: '00000000-0000-7000-8000-000000000302', slug: 'chickwave', name: 'CHICKWAVE', description: 'Fried and grilled chicken.', primaryColor: '#9a5b00' },
  { id: '00000000-0000-7000-8000-000000000303', slug: 'biryanism', name: 'BIRYANISM', description: 'Slow-cooked biryanis and sides.', primaryColor: '#6b3fa0' },
  { id: '00000000-0000-7000-8000-000000000304', slug: 'bch', name: 'BCH', description: 'Biryani and crispy chicken combos.', primaryColor: '#0a665a' },
];

async function main() {
  const { tenantId, companyId, locationId } = SEED;
  await prisma.$transaction(async (tx) => {
    await tx.tenant.upsert({
      where: { id: tenantId },
      update: {},
      create: { id: tenantId, slug: 'tessma-demo', name: 'Tessma Group (demo)' },
    });
    await tx.company.upsert({
      where: { id: companyId },
      update: {},
      create: { id: companyId, tenantId, name: 'Multi-Brand Kitchen', legalName: 'Demo Kitchen Ltd (synthetic)' },
    });
    await tx.location.upsert({
      where: { id: locationId },
      update: {},
      create: {
        id: locationId,
        tenantId,
        companyId,
        slug: 'altrincham',
        name: 'Altrincham Kitchen',
        addressLine1: '1 Example Street', // synthetic address
        city: 'Altrincham',
        postcode: 'WA14 0ZZ',
      },
    });
    for (const brand of BRANDS) {
      await tx.brand.upsert({
        where: { id: brand.id },
        update: { name: brand.name, description: brand.description, primaryColor: brand.primaryColor },
        create: { ...brand, tenantId, companyId },
      });
      await tx.brandLocation.upsert({
        where: { brandId_locationId: { brandId: brand.id, locationId } },
        update: {},
        create: { tenantId, brandId: brand.id, locationId },
      });
    }
  });
  console.log(`Seeded tenant ${tenantId}: 1 company, 1 location, ${BRANDS.length} brands.`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
