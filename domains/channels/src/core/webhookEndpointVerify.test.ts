import crypto from 'node:crypto';
import { expect, it } from 'vitest';
import { verifyEndpointSignature, verifyHmacSha256Signature } from './webhookVerify.js';

const BODY = Buffer.from('{"event_id":"evt-1"}');
const SECRET = 'shared-secret';
const hmac = (secret: string) => crypto.createHmac('sha256', secret).update(BODY).digest('hex');

it('accepts the exact HMAC, ignoring case and surrounding space', () => {
  expect(verifyHmacSha256Signature(BODY, hmac(SECRET), SECRET)).toBe(true);
  expect(verifyHmacSha256Signature(BODY, `  ${hmac(SECRET).toUpperCase()}\n`, SECRET)).toBe(true);
});

it('rejects a wrong secret, a blank signature, and an empty secret', () => {
  expect(verifyHmacSha256Signature(BODY, hmac('other'), SECRET)).toBe(false);
  expect(verifyHmacSha256Signature(BODY, '   ', SECRET)).toBe(false);
  expect(verifyHmacSha256Signature(BODY, hmac(''), '')).toBe(false);
});

it('checks non-eBay channels against the endpoint secret', async () => {
  const base = {
    channel: 'reverb' as const,
    rawBody: BODY,
    signatureHeader: hmac(SECRET),
  };
  await expect(verifyEndpointSignature({ ...base, verificationSecret: SECRET })).resolves.toBe(
    true,
  );
  await expect(verifyEndpointSignature({ ...base, verificationSecret: 'no' })).resolves.toBe(false);
  await expect(verifyEndpointSignature({ ...base, verificationSecret: null })).resolves.toBe(false);
});

it('never accepts an HMAC for eBay, with or without a key resolver', async () => {
  const base = {
    channel: 'ebay' as const,
    rawBody: BODY,
    signatureHeader: hmac(SECRET),
    verificationSecret: SECRET,
  };
  await expect(verifyEndpointSignature(base)).resolves.toBe(false);
  const resolveEbayPublicKey = () => Promise.resolve('unused');
  await expect(verifyEndpointSignature({ ...base, resolveEbayPublicKey })).resolves.toBe(false);
});

it('verifies eBay with the resolved public key', async () => {
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const signature = crypto.sign('SHA256', BODY, pair.privateKey).toString('base64');
  const header = JSON.stringify({ kid: 'k', signature, digest: 'SHA256' });
  await expect(
    verifyEndpointSignature({
      channel: 'ebay',
      rawBody: BODY,
      signatureHeader: Buffer.from(header).toString('base64'),
      verificationSecret: null,
      resolveEbayPublicKey: () =>
        Promise.resolve(pair.publicKey.export({ type: 'spki', format: 'pem' }).toString()),
    }),
  ).resolves.toBe(true);
});
