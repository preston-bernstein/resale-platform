import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createJsonHttpClient, parseHttpUrl, parseRetryAfterMs } from './httpClient.js';

describe('shared/generic/httpClient', () => {
  it('merges baseUrl, default headers, and per-call headers without throwing on HTTP errors', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedAccept = '';
    const stubFetch: typeof fetch = (input) => {
      const req = input as Request;
      capturedUrl = req.url;
      capturedAuth = req.headers.get('authorization') ?? '';
      capturedAccept = req.headers.get('accept') ?? '';
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 404 }));
    };

    const http = createJsonHttpClient({
      baseUrl: 'https://api.example.com/',
      defaultHeaders: { Accept: 'application/json' },
      fetchImpl: stubFetch,
    });
    const res = await http('/v1/items', { headers: { Authorization: 'Bearer tok' } });
    expect(res.status).toBe(404);
    expect(capturedUrl).toBe('https://api.example.com/v1/items');
    expect(capturedAccept).toBe('application/json');
    expect(capturedAuth).toBe('Bearer tok');
  });

  it('parses RFC 7231 Retry-After delta-seconds, HTTP-date, invalid strings, and absent headers', () => {
    expect(parseRetryAfterMs(new Headers())).toBeNull();
    expect(parseRetryAfterMs(new Headers({ 'retry-after': '0' }))).toBe(1000);
    expect(parseRetryAfterMs(new Headers({ 'retry-after': '5' }))).toBe(5000);

    const futureDate = new Date(Date.now() + 15_000).toUTCString();
    const futureMs = parseRetryAfterMs(new Headers({ 'retry-after': futureDate }));
    expect(futureMs).toBeGreaterThanOrEqual(10_000);
    expect(futureMs).toBeLessThanOrEqual(20_000);

    expect(parseRetryAfterMs(new Headers({ 'retry-after': 'not-a-date' }))).toBe(60_000);
  });
});

it('clamps any Retry-After header to null or the range of one second to one day', async () => {
  await fc.assert(
    fc.property(fc.stringMatching(/^[ -~]{0,30}$/), (value) => {
      const ms = parseRetryAfterMs(new Headers({ 'retry-after': value }));
      expect(ms === null || (ms >= 1000 && ms <= 86_400_000)).toBe(true);
    }),
  );
});

describe('parseHttpUrl', () => {
  it('tells http and https apart from other protocols and from non-URLs', () => {
    expect(parseHttpUrl('https://example.test/x')?.isHttp).toBe(true);
    expect(parseHttpUrl('http://example.test')?.isHttp).toBe(true);
    expect(parseHttpUrl('ftp://example.test')).toMatchObject({ isHttp: false });
    expect(parseHttpUrl('ftp://example.test')?.url.protocol).toBe('ftp:');
    expect(parseHttpUrl('not a url')).toBeNull();
  });
});
