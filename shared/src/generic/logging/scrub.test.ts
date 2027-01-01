import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { redactSecrets } from './scrub.js';

describe('shared/generic/scrub', () => {
  it('redacts standard HTTP, OAuth, JSON, and key=value secrets and enforces maxLength', () => {
    const out = redactSecrets(
      'Authorization: Bearer super_secret_token_12345 Discogs token=xyz9876543210 "refresh_token":"rt_secret" api_key=my_key_99',
    );
    expect(out).toContain('Bearer [REDACTED]');
    expect(out).toContain('"refresh_token":"[REDACTED]"');
    expect(out).toContain('api_key=[REDACTED]');
    expect(out).not.toContain('super_secret_token_12345');
    expect(out).not.toContain('xyz9876543210');
    expect(out).not.toContain('rt_secret');
    expect(out).not.toContain('my_key_99');

    expect(redactSecrets('abcdefghij', { maxLength: 10 })).toBe('abcdefghij');
    expect(redactSecrets('abcdefghijk', { maxLength: 10 })).toBe('abcdefg...');
    expect(redactSecrets('abcdef', { maxLength: 3 })).toBe('abc');
    expect(redactSecrets('abcdef', { maxLength: 2 })).toBe('ab');
    expect(redactSecrets('{"accessToken":"tok_abc"} Cookie: sid=1; a=2')).not.toContain('tok_abc');
    expect(redactSecrets('Cookie: sid=1; a=2')).toBe('Cookie: [REDACTED]');
    expect(redactSecrets('Authorization: CustomScheme secret99')).toBe('Authorization: [REDACTED]');
    expect(redactSecrets('postgres://resale_app:super_pw_99@postgres:5432/resale')).toBe(
      'postgres://resale_app:[REDACTED]@postgres:5432/resale',
    );
  });

  it('strips arbitrary Bearer and JSON refresh_token secrets (fast-check)', async () => {
    const tokenArb = fc.stringMatching(/^[A-Za-z0-9._~+-]{12,40}$/);
    await fc.assert(
      fc.property(tokenArb, (tok) => {
        expect(redactSecrets(`Authorization: Bearer ${tok}`)).not.toContain(tok);
        expect(redactSecrets(`{"refresh_token":"${tok}"}`)).not.toContain(tok);
      }),
      { numRuns: 200 },
    );
  });
});

describe('shared/generic/redactSecrets scheme values', () => {
  it('keeps plain words that follow a scheme name', () => {
    for (const text of [
      'OAuth credentials revoked',
      'Bearer token missing',
      'Basic auth is not supported',
      'OAuth 2.0 flow failed.',
      'OAuth re-authorization required',
    ]) {
      expect(redactSecrets(text)).toBe(text);
    }
  });

  it('redacts credential-shaped values and anything after an Authorization header', () => {
    expect(redactSecrets('OAuth abc123def456 rejected')).toBe('OAuth [REDACTED] rejected');
    expect(redactSecrets('Basic dXNlcjpwYXNz')).toBe('Basic [REDACTED]');
    expect(redactSecrets('Bearer qwertyuiopasdfghjklz')).toBe('Bearer [REDACTED]');
    expect(redactSecrets('Bearer AbCdEf')).toBe('Bearer [REDACTED]');
    expect(redactSecrets('Authorization: Bearer secret')).toBe('Authorization: Bearer [REDACTED]');
  });
});

describe('shared/generic/redactSecrets bare Bearer values', () => {
  it.each(['abc', 'hunter', 'letmein', 'qwertyuiopasdfgh', 'open-sesame', 'ABCDEF', 'Swordfish'])(
    'redacts the short value "%s" with no Authorization header',
    (value) => {
      expect(redactSecrets(`sent Bearer ${value} upstream`)).toBe(
        'sent Bearer [REDACTED] upstream',
      );
    },
  );

  it.each([
    'Bearer token missing',
    'Bearer Tokens are required.',
    'Bearer auth failed',
    'Bearer authentication is off',
    'Bearer scheme expected',
    'Bearer redaction and more',
    'send a Bearer token.',
  ])('keeps the prose "%s"', (text) => {
    expect(redactSecrets(text)).toBe(text);
  });

  it('redacts a long word after OAuth or Basic', () => {
    expect(redactSecrets('OAuth qwertyuiopasdfghjklz')).toBe('OAuth [REDACTED]');
    expect(redactSecrets('Basic qwertyuiopasdfghjklz')).toBe('Basic [REDACTED]');
  });
});
