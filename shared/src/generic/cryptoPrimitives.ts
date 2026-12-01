import crypto from 'node:crypto';
import * as oauth from 'oauth4webapi';

const ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEFAULT_OPAQUE_TOKEN_BYTES = 24;

export interface KeyRing {
  currentVersion: number;
  keys: ReadonlyMap<number, Buffer>;
}

export function parseHexKey(hex: string, label = 'key'): Buffer {
  const cleaned = hex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(cleaned)) {
    throw new Error(`${label} must be a 64-character hex string (32 bytes)`);
  }
  return Buffer.from(cleaned, 'hex');
}

export function createKeyRing(entries: Record<number, string>, currentVersion: number): KeyRing {
  const keys = new Map<number, Buffer>();
  for (const [verStr, hex] of Object.entries(entries)) {
    const ver = Number(verStr);
    if (!Number.isInteger(ver) || ver < 1) {
      throw new Error(`Invalid key version: ${verStr}`);
    }
    keys.set(ver, parseHexKey(hex, `master key v${ver}`));
  }
  if (!keys.has(currentVersion)) {
    throw new Error(`Current key version ${currentVersion} not present in KeyRing`);
  }
  return { currentVersion, keys };
}

export function aesGcmEncrypt(key: Buffer, plaintext: Buffer, aad: Buffer): Buffer {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  // WHY: Fixed wire layout [12-byte IV][16-byte auth tag][ciphertext] must match aesGcmDecrypt.
  return Buffer.concat([iv, tag, ciphertext]);
}

export function aesGcmDecrypt(key: Buffer, packed: Buffer, aad: Buffer): Buffer {
  if (packed.length < IV_BYTES + TAG_BYTES) {
    throw new Error('Ciphertext too short');
  }
  const iv = packed.subarray(0, IV_BYTES);
  const tag = packed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = packed.subarray(IV_BYTES + TAG_BYTES);

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Generates an RFC 7636 S256 OAuth 2.0 PKCE code_verifier / code_challenge pair
 * using `oauth4webapi` (MIT).
 */
export async function createPkcePair(): Promise<{ codeVerifier: string; codeChallenge: string }> {
  const codeVerifier = oauth.generateRandomCodeVerifier();
  const codeChallenge = await oauth.calculatePKCECodeChallenge(codeVerifier);
  return { codeVerifier, codeChallenge };
}

/**
 * Generates a cryptographically strong URL-safe opaque token.
 */
export function generateOpaqueToken(bytes = DEFAULT_OPAQUE_TOKEN_BYTES): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
