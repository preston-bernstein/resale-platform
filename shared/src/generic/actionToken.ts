import crypto from 'node:crypto';

const TOKEN_VERSION = 'v1';
const MIN_SECRET_BYTES = 16;
const DERIVED_KEY_BYTES = 32;
const DEFAULT_TTL_SECONDS = 86_400;
const MAX_TTL_SECONDS = 604_800;
const MS_PER_SECOND = 1000;
const EXPECTED_SEGMENTS = 3;
const DEFAULT_HKDF_INFO = 'resale:ntfy-action-token:v1';

export interface SignActionTokenInput {
  tid: string;
  act: string;
  rid: string;
  jti?: string;
  ttlSeconds?: number | undefined;
  nowMs?: number;
}

export interface VerifiedActionToken {
  tid: string;
  act: string;
  rid: string;
  jti: string;
  exp: number;
}

function normalizeSecret(secret: Buffer | string): Buffer {
  const buf = typeof secret === 'string' ? Buffer.from(secret, 'utf8') : secret;
  if (buf.length < MIN_SECRET_BYTES) {
    throw new Error(`Action token secret must be at least ${MIN_SECRET_BYTES} bytes`);
  }
  return buf;
}

function computeHmac(secret: Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', secret).update(data, 'utf8').digest();
}

function isNonEmptyStr(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseVerifiedPayload(raw: unknown): VerifiedActionToken | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const { tid, act, rid, jti, exp } = record;
  if (!isNonEmptyStr(tid) || !isNonEmptyStr(act) || !isNonEmptyStr(rid) || !isNonEmptyStr(jti)) {
    return null;
  }
  if (typeof exp !== 'number' || !Number.isInteger(exp)) return null;
  return { tid, act, rid, jti, exp };
}

/**
 * Derives an isolated 256-bit action-token HMAC subkey from a master KEK via HKDF-SHA256.
 */
export function deriveActionTokenSecret(masterKey: Buffer, info = DEFAULT_HKDF_INFO): Buffer {
  normalizeSecret(masterKey);
  return Buffer.from(
    crypto.hkdfSync('sha256', masterKey, Buffer.alloc(0), info, DERIVED_KEY_BYTES),
  );
}

/**
 * Signs a compact, short-lived, purpose-scoped HMAC-SHA256 action token (`v1.<payload>.<sig>`).
 */
export function signActionToken(secret: Buffer | string, input: SignActionTokenInput): string {
  const key = normalizeSecret(secret);
  const ttl = input.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl <= 0 || ttl > MAX_TTL_SECONDS) {
    throw new Error(`Action token ttlSeconds must be an integer in [1, ${MAX_TTL_SECONDS}]`);
  }
  if (!isNonEmptyStr(input.tid) || !isNonEmptyStr(input.act) || !isNonEmptyStr(input.rid)) {
    throw new Error('Action token tid, act, and rid must be non-empty');
  }
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / MS_PER_SECOND);
  const payload: VerifiedActionToken = {
    tid: input.tid,
    act: input.act,
    rid: input.rid,
    jti: input.jti ?? crypto.randomUUID(),
    exp: nowSec + ttl,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${TOKEN_VERSION}.${encodedPayload}`;
  const sig = computeHmac(key, signingInput).toString('base64url');
  return `${signingInput}.${sig}`;
}

function isValidSignature(key: Buffer, signingInput: string, encodedSig: string): boolean {
  const expectedSig = computeHmac(key, signingInput);
  const providedSig = Buffer.from(encodedSig, 'base64url');
  return (
    providedSig.length === expectedSig.length && crypto.timingSafeEqual(providedSig, expectedSig)
  );
}

function decodeClaims(encodedPayload: string): VerifiedActionToken | null {
  try {
    return parseVerifiedPayload(
      JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')),
    );
  } catch {
    return null;
  }
}

/**
 * Verifies signature (constant-time) and expiry of a signed action token, returning `null` on any failure.
 */
export function verifyActionToken(
  secret: Buffer | string,
  token: string,
  nowMs?: number,
): VerifiedActionToken | null {
  const key = normalizeSecret(secret);
  const parts = token.split('.');
  if (parts.length !== EXPECTED_SEGMENTS) return null;
  const [version, encodedPayload, encodedSig] = parts;
  if (version !== TOKEN_VERSION || !encodedPayload || !encodedSig) return null;
  if (!isValidSignature(key, `${version}.${encodedPayload}`, encodedSig)) return null;

  const claims = decodeClaims(encodedPayload);
  if (!claims) return null;
  const nowSec = Math.floor((nowMs ?? Date.now()) / MS_PER_SECOND);
  return claims.exp > nowSec ? claims : null;
}
