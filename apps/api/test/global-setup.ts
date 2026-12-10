import { execSync } from 'node:child_process';
import { useTestDatabase } from './test-env.js';

/** Once per e2e run: bring the test database's schema up to date with the migrations. */
export default function setup(): void {
  const url = useTestDatabase();
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
}
