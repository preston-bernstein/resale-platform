import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { ConnectorRateLimitedError } from '../../src/core/errors.js';
import { buildAadScope, checkProviderRateLimitHeaders } from '../../src/core/rateLimits.js';

it('turns any delta-seconds Retry-After into a rate limit error', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 1_000_000 }), (seconds) => {
      const headers = new Headers({ 'retry-after': String(seconds) });
      expect(() => checkProviderRateLimitHeaders('ebay', headers, Date.now())).toThrow(
        ConnectorRateLimitedError,
      );
    }),
  );
});

it('builds the same AAD scope whatever the case and padding', async () => {
  await fc.assert(
    fc.property(fc.uuid(), fc.uuid(), (tenant, connection) => {
      expect(buildAadScope(` ${tenant.toUpperCase()} `, connection)).toBe(
        buildAadScope(tenant, connection),
      );
    }),
  );
});
