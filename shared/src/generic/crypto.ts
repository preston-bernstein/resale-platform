import crypto from 'node:crypto';
import { aesGcmDecrypt, aesGcmEncrypt, type KeyRing } from './cryptoPrimitives.js';

export {
  createKeyRing,
  createPkcePair,
  generateOpaqueToken,
  type KeyRing,
  parseHexKey,
  sha256Hex,
  timingSafeEqualStr,
} from './cryptoPrimitives.js';

const KEY_BYTES = 32;

export interface EnvelopeCiphertext {
  encryptedPayload: Buffer;
  wrappedDek: Buffer;
  keyVersion: number;
}

function buildScopedAad(aadScope: string, purpose: string): Buffer {
  if (!aadScope.trim()) {
    throw new Error('Envelope AAD scope must be non-empty');
  }
  return Buffer.from(`${purpose}:${aadScope}`, 'utf8');
}

/**
 * Domain-agnostic Envelope Encryption (AES-256-GCM + fresh 256-bit DEK wrapped by KEK).
 * Binds both ciphertext and wrapped DEK cryptographically to `aadScope` via AEAD AAD.
 */
export function encryptEnvelope(
  keyRing: KeyRing,
  aadScope: string,
  payload: unknown,
): EnvelopeCiphertext {
  const kek = keyRing.keys.get(keyRing.currentVersion);
  if (!kek) {
    throw new Error(`Missing KEK for version ${keyRing.currentVersion}`);
  }
  const serialized: string | undefined = JSON.stringify(payload);
  if (typeof serialized !== 'string') {
    throw new Error('Envelope payload must be JSON-serializable');
  }
  const dek = crypto.randomBytes(KEY_BYTES);
  try {
    const plaintext = Buffer.from(serialized, 'utf8');
    const encryptedPayload = aesGcmEncrypt(dek, plaintext, buildScopedAad(aadScope, 'payload'));
    const wrappedDek = aesGcmEncrypt(
      kek,
      dek,
      buildScopedAad(aadScope, `dek:v${keyRing.currentVersion}`),
    );
    return {
      encryptedPayload,
      wrappedDek,
      keyVersion: keyRing.currentVersion,
    };
  } finally {
    dek.fill(0);
  }
}

export function decryptEnvelope<T = unknown>(
  keyRing: KeyRing,
  aadScope: string,
  envelope: EnvelopeCiphertext,
): T {
  const kek = keyRing.keys.get(envelope.keyVersion);
  if (!kek) {
    throw new Error(`Unknown KEK version ${envelope.keyVersion}`);
  }
  const dek = aesGcmDecrypt(
    kek,
    envelope.wrappedDek,
    buildScopedAad(aadScope, `dek:v${envelope.keyVersion}`),
  );
  try {
    const plaintext = aesGcmDecrypt(
      dek,
      envelope.encryptedPayload,
      buildScopedAad(aadScope, 'payload'),
    );
    return JSON.parse(plaintext.toString('utf8')) as T;
  } finally {
    dek.fill(0);
  }
}

/**
 * Zero-downtime KEK rotation: re-wraps DEK to `keyRing.currentVersion` without touching payload.
 */
export function rewrapEnvelopeDek(
  keyRing: KeyRing,
  aadScope: string,
  envelope: EnvelopeCiphertext,
): EnvelopeCiphertext {
  if (envelope.keyVersion === keyRing.currentVersion) {
    return envelope;
  }
  const oldKek = keyRing.keys.get(envelope.keyVersion);
  const newKek = keyRing.keys.get(keyRing.currentVersion);
  if (!oldKek || !newKek) {
    throw new Error('Missing KEK for rotation');
  }
  const dek = aesGcmDecrypt(
    oldKek,
    envelope.wrappedDek,
    buildScopedAad(aadScope, `dek:v${envelope.keyVersion}`),
  );
  try {
    const wrappedDek = aesGcmEncrypt(
      newKek,
      dek,
      buildScopedAad(aadScope, `dek:v${keyRing.currentVersion}`),
    );
    return {
      encryptedPayload: envelope.encryptedPayload,
      wrappedDek,
      keyVersion: keyRing.currentVersion,
    };
  } finally {
    dek.fill(0);
  }
}
