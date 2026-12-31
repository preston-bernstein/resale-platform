import { defineConfig } from 'vitest/config';

/** Fast pure unit & property test config (`*.test.ts` beside source or in `test/`; zero DB boot). */
export default defineConfig({
  resolve: {
    conditions: ['development'],
  },
  test: {
    environment: 'node',
    include: [
      'shared/src/**/*.test.ts',
      'domains/*/src/**/*.test.ts',
      'domains/*/test/**/*.test.ts',
      'apps/*/src/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', 'apps/web/**', '**/*.integration.test.ts'],
    sequence: { shuffle: true },
    clearMocks: true,
    testTimeout: 10000,
  },
});
