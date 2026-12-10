import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// One .env at the repository root serves Docker Compose, Prisma and the API.
// In CI the variables come from the workflow instead.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Optional here so `prisma generate` works without a database.
    url: process.env.DATABASE_URL,
  },
});
