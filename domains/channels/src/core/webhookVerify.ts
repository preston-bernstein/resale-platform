import crypto from 'node:crypto';
import { z } from 'zod';
import { timingSafeEqualStr } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';

export * from './webhookPayload.js';

const ebaySignatureHeaderSchema = z.object({
  alg: z.string().min(1).optional(),
  kid: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  signature: z.string().min(1),
  digest: z.string().refine((d) => d.toLowerCase() === 'sha1' || d.toLowerCase() === 'sha256', {
    message: 'Unsupported digest algorithm',
  }),
});

export interface EbaySignatureHeader {
  alg?: string;
  kid: string;
  signature: string;
  digest: string;
}
export type PublicKeyResolver = (kid: string) => Promise<string>;

export async function verifyEbayEcdsaSignature(
  rawBody: Buffer,
  xEbaySignatureBase64: string,
  resolvePublicKeyPem: PublicKeyResolver,
): Promise<boolean> {
  if (!xEbaySignatureBase64.trim()) return false;
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(Buffer.from(xEbaySignatureBase64, 'base64').toString('utf8'));
  } catch {
    return false;
  }
  const parsed = ebaySignatureHeaderSchema.safeParse(rawJson);
  if (!parsed.success) return false;

  try {
    const pem = await resolvePublicKeyPem(parsed.data.kid);
    const verify = crypto.createVerify(
      parsed.data.digest.toLowerCase() === 'sha1' ? 'SHA1' : 'SHA256',
    );
    verify.update(rawBody);
    verify.end();
    return verify.verify(pem, Buffer.from(parsed.data.signature, 'base64'));
  } catch {
    // WHY: a bad key or signature encoding must reject the webhook like any other bad signature.
    return false;
  }
}

export function verifyHmacSha256Signature(
  rawBody: Buffer,
  signatureHex: string,
  secret: string,
): boolean {
  const cleanedSig = signatureHex.trim().toLowerCase();
  if (!secret || cleanedSig.length === 0) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqualStr(cleanedSig, expected.toLowerCase());
}

export async function verifyEndpointSignature(params: {
  channel: ChannelId;
  rawBody: Buffer;
  signatureHeader: string;
  verificationSecret: string | null;
  resolveEbayPublicKey?: PublicKeyResolver | undefined;
}): Promise<boolean> {
  if (params.channel === 'ebay') {
    if (!params.resolveEbayPublicKey) return false;
    return verifyEbayEcdsaSignature(
      params.rawBody,
      params.signatureHeader,
      params.resolveEbayPublicKey,
    );
  }
  if (params.verificationSecret) {
    return verifyHmacSha256Signature(
      params.rawBody,
      params.signatureHeader,
      params.verificationSecret,
    );
  }
  return false;
}
