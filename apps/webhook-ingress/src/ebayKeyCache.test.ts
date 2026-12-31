import { describe, expect, it } from 'vitest';
import { configuredEbayKeyResolver } from './ebayKeyCache.js';

describe('apps/webhook-ingress/configuredEbayKeyResolver', () => {
  it('builds a resolver only when both the API base and the token are set', () => {
    const base = 'https://api.ebay.test';
    expect(configuredEbayKeyResolver({ EBAY_NOTIFICATION_API_BASE: base })).toBeUndefined();
    expect(configuredEbayKeyResolver({ EBAY_NOTIFICATION_ACCESS_TOKEN: 't' })).toBeUndefined();
    expect(
      configuredEbayKeyResolver({
        EBAY_NOTIFICATION_API_BASE: base,
        EBAY_NOTIFICATION_ACCESS_TOKEN: 't',
      }),
    ).toBeTypeOf('function');
  });
});
