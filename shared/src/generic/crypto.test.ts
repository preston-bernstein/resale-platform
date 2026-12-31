import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  createKeyRing,
  createPkcePair,
  decryptEnvelope,
  encryptEnvelope,
  generateOpaqueToken,
  rewrapEnvelopeDek,
} from './crypto.js';

const secretSchema = z.object({ secret: z.string() });

describe('shared/generic/crypto', () => {
  it('encrypts/rotates domain-agnostic envelopes, binds AAD, and generates PKCE & opaque tokens', async () => {
    const k1 = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const k2 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const ring1 = createKeyRing({ 1: k1 }, 1);
    const ring2 = createKeyRing({ 1: k1, 2: k2 }, 2);
    const ring2Only = createKeyRing({ 2: k2 }, 2);

    const env = encryptEnvelope(ring1, 'tenant-a:webhook-secret', { secret: 'shh' });
    expect(decryptEnvelope(ring1, 'tenant-a:webhook-secret', env, secretSchema)).toEqual({
      secret: 'shh',
    });
    expect(() => decryptEnvelope(ring1, 'tenant-b:webhook-secret', env, secretSchema)).toThrow();

    const rotated = rewrapEnvelopeDek(ring2, 'tenant-a:webhook-secret', env);
    expect(rotated.keyVersion).toBe(2);
    expect(decryptEnvelope(ring2Only, 'tenant-a:webhook-secret', rotated, secretSchema)).toEqual({
      secret: 'shh',
    });

    const pkce = await createPkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);
    expect(generateOpaqueToken(24).length).toBeGreaterThanOrEqual(32);

    expect(() => createKeyRing({ 1: 'short' }, 1)).toThrow(/64-character hex/);
    expect(() => createKeyRing({ 0: k1 }, 0)).toThrow(/Invalid key version/);
    expect(() => createKeyRing({ 1: k1 }, 2)).toThrow(/not present in KeyRing/);
    expect(() =>
      decryptEnvelope(ring2Only, 'tenant-a:webhook-secret', env, secretSchema),
    ).toThrow();
    expect(() =>
      decryptEnvelope(
        ring1,
        'tenant-a:webhook-secret',
        {
          ...env,
          encryptedPayload: Buffer.from('x'),
        },
        secretSchema,
      ),
    ).toThrow(/too short/i);
    expect(() => rewrapEnvelopeDek(ring2Only, 'tenant-a:webhook-secret', env)).toThrow();
    expect(() => encryptEnvelope(ring1, '   ', { a: 1 })).toThrow(/AAD scope/);
    expect(() => encryptEnvelope(ring1, 'tenant-a:x', Symbol('raw'))).toThrow(/JSON-serializable/);
  });
});

it('rejects a decrypted payload of the wrong shape without echoing it', () => {
  const ring = createKeyRing({ 1: 'a'.repeat(64) }, 1);
  const envelope = encryptEnvelope(ring, 'scope', { secret: 12_345 });
  const schema = z.object({ secret: z.string() });
  expect(() => decryptEnvelope(ring, 'scope', envelope, schema)).toThrow(
    'Decrypted payload does not match the expected shape',
  );
});
