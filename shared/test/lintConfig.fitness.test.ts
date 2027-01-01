import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

describe('lint configuration', () => {
  it('rejects an async function with no await in production and test code', async () => {
    const eslint = new ESLint();
    for (const filePath of [
      'shared/src/generic/http/http.ts',
      'shared/src/generic/http/http.test.ts',
    ]) {
      const config = (await eslint.calculateConfigForFile(filePath)) as {
        rules: Record<string, unknown[]>;
      };
      expect(config.rules['@typescript-eslint/require-await']?.[0]).toBe(2);
    }
  });
});
