import { defineConfig } from 'vitest/config';

/** Fast pure unit & property test config (co-located `*.test.ts` beside source; zero DB boot). */
export default defineConfig({
  resolve: {
    conditions: ['development'],
  },
  test: {
    environment: 'node',
    include: ['shared/src/**/*.test.ts', 'domains/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
    sequence: { shuffle: true },
    clearMocks: true,
    testTimeout: 10000,
  },
});
