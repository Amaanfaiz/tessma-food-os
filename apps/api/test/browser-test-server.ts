import { execSync } from 'node:child_process';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { deleteTenant } from './fixtures.js';
import { useTestDatabase } from './test-env.js';

/**
 * The API for the browser test (apps/web/e2e): the built app, on the TEST database, with fresh demo data.
 * It starts listening only when the data is ready. Started by Playwright, which also passes the port and
 * one-off staff passwords. Needs `npm run build` first.
 */
const url = useTestDatabase(); // refuses anything but a local *_test database
const env = { ...process.env, DATABASE_URL: url };
execSync('npx prisma migrate deploy', { stdio: 'inherit', env });

const prisma = new PrismaService();
const old = await prisma.tenant.findUnique({ where: { slug: 'tessma-demo' }, select: { id: true } });
if (old) await deleteTenant(prisma, old.id);
await prisma.$disconnect();
execSync('npx tsx prisma/seed.ts', { stdio: 'inherit', env: { ...env, SEED_EXTRAS: process.env.SEED_EXTRAS ?? 'off' } }); // the small menu: its names and prices are in the tests

await import(new URL('../dist/main.js', import.meta.url).href);
