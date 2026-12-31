import { expect, it } from 'vitest';
import { ConnectorRateLimitedError } from '../../src/core/errors.js';
import { checkProviderRateLimitHeaders } from '../../src/core/rateLimits.js';
import { parseInboundWebhookPayload } from '../../src/core/webhookPayload.js';

const NOW_MS = Date.parse('2030-01-01T00:00:00Z');

it('measures an HTTP-date Retry-After from the clock it is given', () => {
  const headers = new Headers({ 'retry-after': 'Tue, 01 Jan 2030 00:00:30 GMT' });
  let caught: unknown;
  try {
    checkProviderRateLimitHeaders('ebay', headers, NOW_MS);
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(ConnectorRateLimitedError);
  expect(caught).toMatchObject({ retryAfterMs: 30_000 });
});

it('applies the replay window to the clock it is given', () => {
  const body = Buffer.from(JSON.stringify({ timestamp: NOW_MS / 1000 }));
  expect(parseInboundWebhookPayload(body, NOW_MS / 1000).ok).toBe(true);
  expect(parseInboundWebhookPayload(body, NOW_MS / 1000 + 3600).ok).toBe(false);
});
