import { open } from 'node:fs/promises';
import { deriveActionTokenSecret } from '#generic/actionToken.js';
import { parseHexKey } from '#generic/crypto.js';

/**
 * Loads the HMAC signing key for ntfy 1-tap quick-actions:
 * uses explicit `NTFY_ACTION_SECRET` when provided, otherwise derives an isolated
 * HKDF-SHA256 subkey from `MASTER_KEY_FILE` using a single file descriptor.
 */
export async function loadActionTokenSecret(params: {
  explicitSecret?: string;
  masterKeyFile?: string;
  onUnreadable?: (reason: string) => void;
}): Promise<Buffer | undefined> {
  if (params.explicitSecret) return Buffer.from(params.explicitSecret, 'utf8');
  if (!params.masterKeyFile) return undefined;

  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(params.masterKeyFile, 'r');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'EACCES') {
      params.onUnreadable?.(code);
      return undefined;
    }
    throw err;
  }
  try {
    const info = await handle.stat();
    if (!info.isFile()) {
      throw new Error(`MASTER_KEY_FILE is not a regular file: ${params.masterKeyFile}`);
    }
    const hex = (await handle.readFile('utf8')).trim();
    return deriveActionTokenSecret(parseHexKey(hex, 'MASTER_KEY_FILE'));
  } finally {
    await handle.close();
  }
}
