import crypto from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { verifyEbayEcdsaSignature } from './webhookVerify.js';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
const PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const BODY = Buffer.from('{"notification":"sold"}');

function sign(algorithm: string): string {
  return crypto.sign(algorithm, BODY, privateKey).toString('base64');
}

function header(overrides: Record<string, unknown> = {}): string {
  const fields = {
    alg: 'ecdsa',
    kid: 'key-1',
    signature: sign('SHA1'),
    digest: 'SHA1',
    ...overrides,
  };
  return Buffer.from(JSON.stringify(fields)).toString('base64');
}

const resolver = () => vi.fn((_kid: string) => Promise.resolve(PEM));

it.each([
  ['SHA1', 'SHA1'],
  ['sha1', 'SHA1'],
  ['SHA256', 'SHA256'],
  ['Sha256', 'SHA256'],
])('accepts a signature declared as %s', async (digest, algorithm) => {
  const resolve = resolver();
  const value = header({ digest, signature: sign(algorithm) });
  await expect(verifyEbayEcdsaSignature(BODY, value, resolve)).resolves.toBe(true);
  expect(resolve).toHaveBeenCalledExactlyOnceWith('key-1');
});

it('accepts a header without alg and a kid of exactly 128 characters', async () => {
  const value = header({ alg: undefined, kid: 'A_-9'.repeat(32) });
  await expect(verifyEbayEcdsaSignature(BODY, value, resolver())).resolves.toBe(true);
});

it('rejects a changed body and a digest that does not match the signature', async () => {
  const changed = Buffer.from('{"notification":"gone"}');
  await expect(verifyEbayEcdsaSignature(changed, header(), resolver())).resolves.toBe(false);
  const mismatched = header({ digest: 'SHA256' });
  await expect(verifyEbayEcdsaSignature(BODY, mismatched, resolver())).resolves.toBe(false);
});

it.each([
  ['an empty header', ''],
  ['a blank header', '   '],
  ['text that is not JSON', Buffer.from('not json').toString('base64')],
  ['an unsupported digest', header({ digest: 'md5' })],
  ['an empty alg', header({ alg: '' })],
  ['an empty signature', header({ signature: '' })],
  ['a missing kid', header({ kid: undefined })],
  ['a kid of 129 characters', header({ kid: 'a'.repeat(129) })],
  ['a kid with a bad first character', header({ kid: '/key' })],
  ['a kid with a bad last character', header({ kid: 'key/' })],
])('rejects %s without asking for a key', async (_name, value) => {
  const resolve = resolver();
  await expect(verifyEbayEcdsaSignature(BODY, value, resolve)).resolves.toBe(false);
  expect(resolve).not.toHaveBeenCalled();
});

it('rejects when the key cannot be fetched or parsed', async () => {
  const failing = () => Promise.reject(new Error('key service down'));
  await expect(verifyEbayEcdsaSignature(BODY, header(), failing)).resolves.toBe(false);
  await expect(
    verifyEbayEcdsaSignature(BODY, header(), () => Promise.resolve('junk')),
  ).resolves.toBe(false);
});
