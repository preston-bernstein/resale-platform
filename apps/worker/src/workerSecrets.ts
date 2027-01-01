import { open } from 'node:fs/promises';
import { deriveActionTokenSecret } from '#generic/security/actionToken.js';
import { createKeyRing, type KeyRing, parseHexKey } from '#generic/security/crypto.js';

/**
 * Loads the primary AEAD KeyRing (version 1) from `MASTER_KEY_FILE` for credential envelope encryption.
 */
export async function loadMasterKeyRing(params: {
  masterKeyFile?: string | undefined;
  onUnreadable?: (reason: string) => void;
}): Promise<KeyRing | undefined> {
  const hex = await readMasterKeyHex(params);
  if (!hex) return undefined;
  return createKeyRing({ 1: hex }, 1);
}

/**
 * Loads the HMAC signing key for ntfy 1-tap quick-actions:
 * uses explicit `NTFY_ACTION_SECRET` when provided, otherwise derives an isolated
 * HKDF-SHA256 subkey from `MASTER_KEY_FILE` using a single file descriptor.
 */
export async function loadActionTokenSecret(params: {
  explicitSecret?: string | undefined;
  masterKeyFile?: string | undefined;
  onUnreadable?: (reason: string) => void;
}): Promise<Buffer | undefined> {
  if (params.explicitSecret) return Buffer.from(params.explicitSecret, 'utf8');
  const hex = await readMasterKeyHex(params);
  if (!hex) return undefined;
  return deriveActionTokenSecret(parseHexKey(hex, 'MASTER_KEY_FILE'));
}

async function readMasterKeyHex(params: {
  masterKeyFile?: string | undefined;
  onUnreadable?: (reason: string) => void;
}): Promise<string | undefined> {
  if (!params.masterKeyFile) return undefined;
  let keyFile: Awaited<ReturnType<typeof open>>;
  try {
    keyFile = await open(params.masterKeyFile, 'r');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'EACCES') {
      params.onUnreadable?.(code);
      return undefined;
    }
    throw err;
  }
  try {
    const stats = await keyFile.stat();
    if (!stats.isFile()) {
      throw new Error(`MASTER_KEY_FILE is not a regular file: ${params.masterKeyFile}`);
    }
    return (await keyFile.readFile('utf8')).trim();
  } finally {
    await keyFile.close();
  }
}
