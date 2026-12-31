import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    conditions: ['development'],
  },
  test: {
    environment: 'node',
    exclude: ['**/node_modules/**', 'apps/web/**'],
    include: [
      'shared/src/**/*.test.ts',
      'shared/test/**/*.fitness.test.ts',
      'domains/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.ts',
      'domains/*/test/**/*.integration.test.ts',
      'apps/*/test/**/*.integration.test.ts',
    ],
    sequence: { shuffle: true },
    clearMocks: true,
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['text-summary', 'json'],
      include: ['shared/src/**/*.ts', 'domains/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/index.ts',
        '**/types.ts',
        'apps/web/**',
        'shared/src/generic/money.ts',
        'shared/src/product/kysely.ts',
        'apps/migrate/src/*Cli.ts',
        'apps/doctor/src/*Cli.ts',
        'apps/worker/src/worker.ts',
      ],
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 95,
        branches: 75,
      },
    },
  },
});
