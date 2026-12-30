import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/test-env.ts'],
    // Passwords are slow to check on purpose, and some tests check several: 5 seconds is too short on a busy computer.
    testTimeout: 20_000,
    // Test files share one database: run them one after another.
    fileParallelism: false,
  },
});
