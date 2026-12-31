/**
 * Synthetic demo data: one tenant, one company, the multi-brand kitchen and its four brands.
 * Fixed ids so tests, docs and the web app can refer to them. Safe to run repeatedly:
 * it upserts, so existing rows are updated rather than duplicated. Demo menus: seed-menu.ts. Five more kitchens,
 * six more brands and fuller menus: seed-extras.ts and seed-more.ts (left out with SEED_EXTRAS=off, for the browser test).
 *
 * Demo staff accounts are created only if their passwords are set in the git-ignored .env
 * (SEED_ADMIN_PASSWORD, SEED_KITCHEN_PASSWORD, SEED_DRIVER_PASSWORD). No password is ever committed.
 */
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { SUGGESTED } from '../src/loyalty/loyalty.schemas.js';
import { hashPassword, PASSWORD_MAX, PASSWORD_MIN } from '../src/auth/password.js';
import { seedChoices, seedOptionAllergens } from './seed-choices.js';
import { seedDiets } from './seed-diets.js';
import { seedExtras } from './seed-extras.js';
import { seedMenus } from './seed-menu.js';
import { seedPhotos, seedPictures } from './seed-pictures.js';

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

/** Synthetic accounts on the reserved example.test domain. */
const STAFF = [
  { id: '00000000-0000-7000-8000-000000000401', email: 'admin@tessma.example.test', name: 'Demo Admin', role: 'admin', passwordVar: 'SEED_ADMIN_PASSWORD' },
  { id: '00000000-0000-7000-8000-000000000402', email: 'kitchen@tessma.example.test', name: 'Demo Kitchen', role: 'kitchen', passwordVar: 'SEED_KITCHEN_PASSWORD' },
  { id: '00000000-0000-7000-8000-000000000403', email: 'driver@tessma.example.test', name: 'Demo Driver', role: 'driver', passwordVar: 'SEED_DRIVER_PASSWORD' },
] as const;

const BRANDS = [
  { id: '00000000-0000-7000-8000-000000000301', slug: 'bunmob', name: 'BUNMOB', description: 'Smash burgers and loaded fries.', primaryColor: '#b3261e' },
  { id: '00000000-0000-7000-8000-000000000302', slug: 'chickwave', name: 'CHICKWAVE', description: 'Fried and grilled chicken.', primaryColor: '#9a5b00' },
  { id: '00000000-0000-7000-8000-000000000303', slug: 'biryanism', name: 'BIRYANISM', description: 'Slow-cooked biryanis and sides.', primaryColor: '#6b3fa0' },
  { id: '00000000-0000-7000-8000-000000000304', slug: 'bch', name: 'BCH', description: 'Biryani and crispy chicken combos.', primaryColor: '#0a665a' },
];

/** Example stations, until the manager confirms the real ones: which menu categories each one cooks. */
const STATIONS: { name: string; cooks: [brandSlug: string, category: string][] }[] = [
  { name: 'Grill', cooks: [['bunmob', 'Burgers']] },
  { name: 'Fryer', cooks: [['bunmob', 'Sides'], ['chickwave', 'Chicken']] },
  { name: 'Rice', cooks: [['biryanism', 'Biryani'], ['bch', 'Combos']] },
  { name: 'Cold', cooks: [['biryanism', 'Sides'], ['bch', 'Drinks']] },
];

/** Only for a kitchen without stations, so changes made in the admin screens survive a re-seed. */
/** Made-up fees, minimums and times: the real ones are for the business to give. */
const DELIVERY_AREAS = [
  { name: 'Near the kitchen', codes: ['WA14', 'WA15'], feePence: 199, minOrderPence: 1200, minMinutes: 30, maxMinutes: 45 },
  { name: 'Further away', codes: ['M33', 'WA13', 'WA16'], feePence: 349, minOrderPence: 1800, minMinutes: 45, maxMinutes: 60 },
];
async function seedDeliveryAreas(tenantId: string, locationId: string) {
  if ((await prisma.deliveryArea.count({ where: { tenantId, locationId } })) > 0) return;
  for (const { codes, ...area } of DELIVERY_AREAS) {
    const { id: areaId } = await prisma.deliveryArea.create({ data: { tenantId, locationId, ...area } });
    await prisma.deliveryPostcode.createMany({ data: codes.map((code) => ({ tenantId, locationId, areaId, code })) });
  }
}

async function seedStations(tenantId: string, locationId: string) {
  if ((await prisma.station.count({ where: { tenantId, locationId } })) > 0) return;
  await prisma.$transaction(async (tx) => {
    for (const { name, cooks } of STATIONS) {
      const station = await tx.station.create({ data: { tenantId, locationId, name } });
      const categories = await tx.category.findMany({
        where: { tenantId, OR: cooks.map(([slug, category]) => ({ name: category, brand: { slug } })) },
        select: { id: true },
      });
      await tx.categoryStation.createMany({
        data: categories.map((c) => ({ tenantId, locationId, stationId: station.id, categoryId: c.id })),
      });
    }
  });
  console.log(`Stations: ${STATIONS.length} example stations created.`);
}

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
        phone: '0161 496 0100', // Ofcom keeps these numbers for made-up use: nobody has them
        busyOrders: 3, // an example, until the kitchen knows its own numbers
        busyMinutes: 5,
      },
    });
    // Opening hours only if none are set, so changes made in the admin screens survive a re-seed.
    if ((await tx.openingHours.count({ where: { tenantId, locationId } })) === 0) {
      await tx.openingHours.createMany({
        data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ tenantId, locationId, weekday, opensMinute: 11 * 60, closesMinute: 22 * 60 })),
      });
    }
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
  await seedMenus(prisma, tenantId);
  await seedStations(tenantId, locationId);
  await seedDeliveryAreas(tenantId, locationId);
  await seedPictures(prisma, tenantId);
  await seedPhotos(prisma, tenantId);
  if (process.env.SEED_EXTRAS !== 'off') {
    await seedExtras(prisma, tenantId, companyId); // sets its own pictures
    await seedChoices(prisma, tenantId);
  }
  await seedOptionAllergens(prisma, tenantId);
  await seedDiets(prisma, tenantId);
  // Made-up catering packages and prices (ADR 0024), only if there are none.
  if ((await prisma.cateringItem.count({ where: { tenantId } })) === 0) {
    await prisma.cateringItem.createMany({
      data: [
        { tenantId, kind: 'package', name: 'Sharing table', description: 'Two mains, rice and salad. (Made up.)', pricePence: 950, minGuests: 15 },
        { tenantId, kind: 'package', name: 'Street food mix', description: 'Mini burgers, wings and loaded fries. (Made up.)', pricePence: 1350, minGuests: 20 },
        { tenantId, kind: 'package', name: 'Grand feast', description: 'Three starters, four mains and all the sides. (Made up.)', pricePence: 1900, minGuests: 40 },
        { tenantId, kind: 'per_guest', name: 'Soft drinks', pricePence: 175 },
        { tenantId, kind: 'per_guest', name: 'Dessert', pricePence: 275 },
        { tenantId, kind: 'fixed', name: 'Delivery and setting up', pricePence: 3000 },
      ],
    });
  }
  // Made-up tables (ADR 0028). Only while there are none, so an admin's own are kept.
  if ((await prisma.diningTable.count({ where: { tenantId, locationId } })) === 0) {
    const seats = [2, 2, 4, 4, 4, 6, 6, 8];
    await prisma.diningTable.createMany({ data: seats.map((n, i) => ({ tenantId, locationId, label: String(i + 1), seats: n })) });
  }
  // Demo loyalty rules (ADR 0016). An admin's own changes are kept.
  await prisma.loyaltySettings.upsert({ where: { tenantId }, create: { tenantId, ...SUGGESTED, isActive: true }, update: {} });

  for (const { passwordVar, ...staff } of STAFF) {
    const password = process.env[passwordVar];
    if (!password) {
      console.log(`Skipped ${staff.email}: set ${passwordVar} in .env to create it.`);
      continue;
    }
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      throw new Error(`${passwordVar} must be ${PASSWORD_MIN}–${PASSWORD_MAX} characters.`);
    }
    const passwordHash = await hashPassword(password);
    await prisma.staffUser.upsert({
      where: { id: staff.id },
      update: { passwordHash, isActive: true, mustChangePassword: false },
      create: { ...staff, tenantId, passwordHash },
    });
    // Kitchen staff and drivers only see kitchens they are given. Only if none are set, so admin changes survive a re-seed.
    if (staff.role !== 'admin' && (await prisma.staffLocation.count({ where: { tenantId, userId: staff.id } })) === 0) {
      await prisma.staffLocation.create({ data: { tenantId, userId: staff.id, locationId } });
    }
    console.log(`Staff account ready: ${staff.email} (${staff.role}); password from ${passwordVar}.`);
  }
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
