import { expect, it } from 'vitest';
import {
  ChannelCooldownError,
  ConnectorAuthRevokedError,
  ConnectorError,
  ConnectorGatingError,
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
  ConnectorUnsupportedOperationError,
  UnsupportedCategoryError,
} from '../../src/core/errors.js';

const UNTIL = new Date('2027-01-02T03:04:05.000Z');

it.each([
  {
    make: () => new ConnectorGatingError('circuit_open', 'c1'),
    message: 'Connector call blocked: circuit_open for connection c1',
    code: 'CONNECTOR_GATING',
    httpStatus: 503,
    retryable: true,
    details: { kind: 'circuit_open', connectionId: 'c1' },
  },
  {
    make: () => new ConnectorGatingError('missing_consent', 'c1'),
    message: 'Connector call blocked: missing_consent for connection c1',
    code: 'CONNECTOR_GATING',
    httpStatus: 412,
    retryable: false,
    details: { kind: 'missing_consent', connectionId: 'c1' },
  },
  {
    make: () => new UnsupportedCategoryError('discogs', 'clothing'),
    message: 'Channel discogs does not support category clothing',
    code: 'UNSUPPORTED_CATEGORY',
    httpStatus: 422,
    retryable: false,
    details: { channel: 'discogs', category: 'clothing' },
  },
  {
    make: () => new ConnectorNotConfiguredError('ebay', 'EBAY_ID'),
    message: 'ebay adapter not configured: missing EBAY_ID',
    code: 'CONNECTOR_NOT_CONFIGURED',
    httpStatus: 503,
    retryable: false,
    details: { channel: 'ebay', missingVar: 'EBAY_ID' },
  },
  {
    make: () => new ConnectorUnsupportedOperationError('depop', 'relist'),
    message: 'depop automation has no recipe for relist',
    code: 'UNSUPPORTED_OPERATION',
    httpStatus: 422,
    retryable: false,
    details: { channel: 'depop', operation: 'relist' },
  },
  {
    make: () => new ConnectorRateLimitedError('etsy', 5000),
    message: 'Rate limited by etsy; retry after 5000ms',
    code: 'CONNECTOR_RATE_LIMITED',
    httpStatus: 429,
    retryable: true,
    details: { channel: 'etsy', retryAfterMs: 5000 },
  },
  {
    make: () => new ChannelCooldownError('poshmark', 'share_cap', UNTIL),
    message: 'poshmark blocked by share_cap until 2027-01-02T03:04:05.000Z',
    code: 'CHANNEL_COOLDOWN',
    httpStatus: 429,
    retryable: true,
    details: { channel: 'poshmark', kind: 'share_cap', cooldownUntil: UNTIL.toISOString() },
  },
  {
    make: () => new ConnectorAuthRevokedError('ebay', 'c2'),
    // WHY: the scrubber redacts the word after "OAuth", so only the stable tail is pinned.
    message: 'revoked (invalid_grant) for connection c2',
    code: 'CONNECTOR_AUTH_REVOKED',
    httpStatus: 401,
    retryable: false,
    details: { channel: 'ebay', connectionId: 'c2' },
  },
  {
    make: () => new ConnectorPlatformError('reverb', 'BOOM', 'it broke'),
    message: '[reverb] BOOM: it broke',
    code: 'BOOM',
    httpStatus: 502,
    retryable: true,
    details: { channel: 'reverb', platformCode: 'BOOM' },
  },
])('describes $code ($httpStatus)', ({ make, message, ...fields }) => {
  const error = make();
  expect(error).toBeInstanceOf(ConnectorError);
  expect(error.message.endsWith(message)).toBe(true);
  expect(error).toMatchObject(fields);
});

it('scrubs secrets from a connector message and keeps the cause', () => {
  const cause = new Error('raw');
  const error = new ConnectorPlatformError('ebay', 'BOOM', 'Bearer abcdef0123456789', cause);
  expect(error.message).not.toContain('abcdef0123456789');
  expect(error.cause).toBe(cause);
});
