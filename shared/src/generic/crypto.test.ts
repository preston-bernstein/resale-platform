import { describe, expect, it } from 'vitest';
import {
  createKeyRing,
  createPkcePair,
  decryptEnvelope,
  encryptEnvelope,
  generateOpaqueToken,
  rewrapEnvelopeDek,
} from './crypto.js';

describe('shared/generic/crypto', () => {
  it('encrypts/rotates domain-agnostic envelopes, binds AAD, and generates PKCE & opaque tokens', async () => {
    const k1 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const k2 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const ring1 = createKeyRing({ 1: k1 }, 1);
    const ring2 = createKeyRing({ 1: k1, 2: k2 }, 2);
    const ring2Only = createKeyRing({ 2: k2 }, 2);

    const env = encryptEnvelope(ring1, 'tenant-a:webhook-secret', { secret: 'shh' });
    expect(decryptEnvelope<{ secret: string }>(ring1, 'tenant-a:webhook-secret', env)).toEqual({
      secret: 'shh',
    });
    expect(() => decryptEnvelope(ring1, 'tenant-b:webhook-secret', env)).toThrow();

    const rotated = rewrapEnvelopeDek(ring2, 'tenant-a:webhook-secret', env);
    expect(rotated.keyVersion).toBe(2);
    expect(
      decryptEnvelope<{ secret: string }>(ring2Only, 'tenant-a:webhook-secret', rotated),
    ).toEqual({
      secret: 'shh',
    });

    const pkce = await createPkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);
    expect(generateOpaqueToken(24).length).toBeGreaterThanOrEqual(32);

    expect(() => createKeyRing({ 1: 'short' }, 1)).toThrow(/64-character hex/);
    expect(() => createKeyRing({ 0: k1 }, 0)).toThrow(/Invalid key version/);
    expect(() => createKeyRing({ 1: k1 }, 2)).toThrow(/not present in KeyRing/);
    expect(() => decryptEnvelope(ring2Only, 'tenant-a:webhook-secret', env)).toThrow();
    expect(() =>
      decryptEnvelope(ring1, 'tenant-a:webhook-secret', {
        ...env,
        encryptedPayload: Buffer.from('x'),
      }),
    ).toThrow(/too short/i);
    expect(() => rewrapEnvelopeDek(ring2Only, 'tenant-a:webhook-secret', env)).toThrow();
    expect(() => encryptEnvelope(ring1, '   ', { a: 1 })).toThrow(/AAD scope/);
    expect(() => encryptEnvelope(ring1, 'tenant-a:x', Symbol('raw'))).toThrow(/JSON-serializable/);
  });
});
