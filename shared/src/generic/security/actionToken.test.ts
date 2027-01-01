import crypto from 'node:crypto';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { deriveActionTokenSecret, signActionToken, verifyActionToken } from './actionToken.js';

const TEST_MASTER_KEY = Buffer.alloc(32, 0xab);
const TEST_SECRET = deriveActionTokenSecret(TEST_MASTER_KEY);

it('derives deterministic HKDF subkeys distinct from the master key and other info domains', () => {
  const a = deriveActionTokenSecret(TEST_MASTER_KEY);
  const b = deriveActionTokenSecret(TEST_MASTER_KEY);
  const other = deriveActionTokenSecret(TEST_MASTER_KEY, 'other:purpose:v1');

  expect(a.length).toBe(32);
  expect(a.equals(b)).toBe(true);
  expect(a.equals(TEST_MASTER_KEY)).toBe(false);
  expect(a.equals(other)).toBe(false);
});

const NOW_MS = 1_700_000_000_000;
const CLAIMS = {
  tid: '00000000-0000-4000-8000-000000000000',
  act: 'reservation.release',
  rid: '11111111-1111-4111-8111-111111111111',
};

function signSample() {
  return signActionToken(TEST_SECRET, {
    ...CLAIMS,
    ttlSeconds: 600,
    nowMs: NOW_MS,
  });
}

function signedPayload(rawPayload: string): string {
  const payload = Buffer.from(rawPayload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TEST_SECRET).update(`v1.${payload}`).digest('base64url');
  return `v1.${payload}.${sig}`;
}

it('signs and verifies valid tokens', () => {
  const verified = verifyActionToken(TEST_SECRET, signSample(), NOW_MS + 1000);
  expect(verified).toMatchObject({
    ...CLAIMS,
    exp: Math.floor(NOW_MS / 1000) + 600,
  });
  expect(verified?.jti).toMatch(/^[0-9a-f-]{36}$/);
});

it('fails closed on expired tokens and on the wrong secret', () => {
  const token = signSample();
  expect(verifyActionToken(TEST_SECRET, token, NOW_MS + 600_000)).toBeNull();
  const wrongSecret = deriveActionTokenSecret(Buffer.alloc(32, 0xcd));
  expect(verifyActionToken(wrongSecret, token, NOW_MS + 1000)).toBeNull();
});

it('fails closed on tampered or malformed tokens', () => {
  const token = signSample();
  const verified = verifyActionToken(TEST_SECRET, token, NOW_MS + 1000);
  const [ver, payload, sig] = token.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ ...verified, act: 'other.action' }),
    'utf8',
  ).toString('base64url');
  expect(verifyActionToken(TEST_SECRET, `${ver}.${tamperedPayload}.${sig}`, NOW_MS)).toBeNull();
  expect(verifyActionToken(TEST_SECRET, `${ver}.${payload}.${sig}x`, NOW_MS)).toBeNull();
  expect(verifyActionToken(TEST_SECRET, `v2.${payload}.${sig}`, NOW_MS)).toBeNull();
  expect(verifyActionToken(TEST_SECRET, 'not-a-token', NOW_MS)).toBeNull();
});

it('fails closed on a valid signature over a non-JSON or incomplete payload', () => {
  expect(verifyActionToken(TEST_SECRET, signedPayload('not-json'), NOW_MS)).toBeNull();
  expect(
    verifyActionToken(TEST_SECRET, signedPayload(JSON.stringify({ tid: 'a' })), NOW_MS),
  ).toBeNull();
});

it('rejects weak secrets, invalid TTLs, and blank claims', () => {
  expect(() => signActionToken('short', { tid: 't', act: 'a', rid: 'r' })).toThrow(/16 bytes/);
  expect(() =>
    signActionToken(TEST_SECRET, {
      tid: 't',
      act: 'a',
      rid: 'r',
      ttlSeconds: 0,
    }),
  ).toThrow(/ttlSeconds/);
  expect(() =>
    signActionToken(TEST_SECRET, {
      tid: 't',
      act: 'a',
      rid: 'r',
      ttlSeconds: 999_999,
    }),
  ).toThrow(/ttlSeconds/);
  expect(() => signActionToken(TEST_SECRET, { tid: ' ', act: 'a', rid: 'r' })).toThrow(/non-empty/);
});

it('property: every signed token round-trips its claims under the signing key', async () => {
  await fc.assert(
    fc.property(
      fc.uuid(),
      fc.constantFrom('reservation.release', 'manual_task.complete'),
      fc.uuid(),
      fc.integer({ min: 1, max: 86_400 }),
      (tid, act, rid, ttlSeconds) => {
        const nowMs = 1_750_000_000_000;
        const token = signActionToken(TEST_SECRET, {
          tid,
          act,
          rid,
          ttlSeconds,
          nowMs,
        });
        const verified = verifyActionToken(TEST_SECRET, token, nowMs);
        expect(verified).not.toBeNull();
        expect(verified?.tid).toBe(tid);
        expect(verified?.act).toBe(act);
        expect(verified?.rid).toBe(rid);
      },
    ),
  );
});

it('fails closed on an expiry that is not a safe integer', () => {
  const claims = JSON.stringify({ ...CLAIMS, jti: 'nonce', exp: 1e300 });
  expect(verifyActionToken(TEST_SECRET, signedPayload(claims), NOW_MS)).toBeNull();
});
