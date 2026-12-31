import { existsSync } from 'node:fs';

/**
 * Points the API at the TEST database. Refuses anything that isn't a local database whose name
 * ends in "_test", so e2e tests can never touch development or real data.
 */
export function useTestDatabase(): string {
  const rootEnv = new URL('../../../.env', import.meta.url);
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.example).');
  const parsed = new URL(url);
  if (!['localhost', '127.0.0.1', '::1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must be a local database whose name ends in _test.');
  }
  process.env.DATABASE_URL = url;
  // Tests never talk to Stripe, also when this computer has keys. Empty, not deleted: main.ts reads .env again and keeps what is set.
  for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET']) process.env[name] = '';
  return url;
}

useTestDatabase();
