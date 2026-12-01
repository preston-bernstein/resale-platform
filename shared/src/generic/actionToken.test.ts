import crypto from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deriveActionTokenSecret, signActionToken, verifyActionToken } from './actionToken.js';

const TEST_MASTER_KEY = Buffer.alloc(32, 0xab);
const TEST_SECRET = deriveActionTokenSecret(TEST_MASTER_KEY);

describe('shared/generic/actionToken', () => {
  it('derives deterministic HKDF subkeys distinct from the master key and other info domains', () => {
    const a = deriveActionTokenSecret(TEST_MASTER_KEY);
    const b = deriveActionTokenSecret(TEST_MASTER_KEY);
    const other = deriveActionTokenSecret(TEST_MASTER_KEY, 'other:purpose:v1');

    expect(a.length).toBe(32);
    expect(a.equals(b)).toBe(true);
    expect(a.equals(TEST_MASTER_KEY)).toBe(false);
    expect(a.equals(other)).toBe(false);
  });

  it('signs and verifies valid tokens and rejects tampered, expired, or malformed tokens', () => {
    const nowMs = 1_700_000_000_000;
    const token = signActionToken(TEST_SECRET, {
      tid: '00000000-0000-4000-8000-000000000000',
      act: 'reservation.release',
      rid: '11111111-1111-4111-8111-111111111111',
      ttlSeconds: 600,
      nowMs,
    });

    const verified = verifyActionToken(TEST_SECRET, token, nowMs + 1000);
    expect(verified).toMatchObject({
      tid: '00000000-0000-4000-8000-000000000000',
      act: 'reservation.release',
      rid: '11111111-1111-4111-8111-111111111111',
      exp: Math.floor(nowMs / 1000) + 600,
    });
    expect(verified?.jti).toMatch(/^[0-9a-f-]{36}$/);

    // Expired token fails closed
    expect(verifyActionToken(TEST_SECRET, token, nowMs + 600_000)).toBeNull();

    // Wrong secret fails closed
    const wrongSecret = deriveActionTokenSecret(Buffer.alloc(32, 0xcd));
    expect(verifyActionToken(wrongSecret, token, nowMs + 1000)).toBeNull();

    // Tampered payload or signature fails closed
    const [ver, payload, sig] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...verified, act: 'other.action' }),
      'utf8',
    ).toString('base64url');
    expect(verifyActionToken(TEST_SECRET, `${ver}.${tamperedPayload}.${sig}`, nowMs)).toBeNull();
    expect(verifyActionToken(TEST_SECRET, `${ver}.${payload}.${sig}x`, nowMs)).toBeNull();
    expect(verifyActionToken(TEST_SECRET, `v2.${payload}.${sig}`, nowMs)).toBeNull();
    expect(verifyActionToken(TEST_SECRET, 'not-a-token', nowMs)).toBeNull();

    // Valid signature over non-JSON or incomplete payload fails closed
    const badJsonPayload = Buffer.from('not-json', 'utf8').toString('base64url');
    const badJsonSig = crypto
      .createHmac('sha256', TEST_SECRET)
      .update(`v1.${badJsonPayload}`)
      .digest('base64url');
    expect(verifyActionToken(TEST_SECRET, `v1.${badJsonPayload}.${badJsonSig}`, nowMs)).toBeNull();

    const incompletePayload = Buffer.from(JSON.stringify({ tid: 'a' }), 'utf8').toString(
      'base64url',
    );
    const incompleteSig = crypto
      .createHmac('sha256', TEST_SECRET)
      .update(`v1.${incompletePayload}`)
      .digest('base64url');
    expect(
      verifyActionToken(TEST_SECRET, `v1.${incompletePayload}.${incompleteSig}`, nowMs),
    ).toBeNull();
  });

  it('rejects weak secrets, invalid TTLs, and blank claims', () => {
    expect(() => signActionToken('short', { tid: 't', act: 'a', rid: 'r' })).toThrow(/16 bytes/);
    expect(() =>
      signActionToken(TEST_SECRET, { tid: 't', act: 'a', rid: 'r', ttlSeconds: 0 }),
    ).toThrow(/ttlSeconds/);
    expect(() =>
      signActionToken(TEST_SECRET, { tid: 't', act: 'a', rid: 'r', ttlSeconds: 999_999 }),
    ).toThrow(/ttlSeconds/);
    expect(() => signActionToken(TEST_SECRET, { tid: ' ', act: 'a', rid: 'r' })).toThrow(
      /non-empty/,
    );
  });

  it('property: every signed token round-trips its claims under the signing key', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.constantFrom('reservation.release', 'manual_task.complete'),
        fc.uuid(),
        fc.integer({ min: 1, max: 86_400 }),
        (tid, act, rid, ttlSeconds) => {
          const nowMs = 1_750_000_000_000;
          const token = signActionToken(TEST_SECRET, { tid, act, rid, ttlSeconds, nowMs });
          const verified = verifyActionToken(TEST_SECRET, token, nowMs);
          expect(verified).not.toBeNull();
          expect(verified?.tid).toBe(tid);
          expect(verified?.act).toBe(act);
          expect(verified?.rid).toBe(rid);
        },
      ),
    );
  });
});
