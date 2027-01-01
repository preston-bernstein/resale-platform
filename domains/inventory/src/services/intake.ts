import { addMinutes } from 'date-fns';
import QRCode from 'qrcode';
import type { DbClient } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import { parseHttpUrl } from '#generic/http/httpClient.js';
import { generateOpaqueToken, sha256Hex } from '#generic/security/crypto.js';
import { endActivePairingTokens, insertPairingToken, lockItemExists } from '../repo/itemRepo.js';

export {
  type DiscogsLookupResult,
  type IsbnLookupResult,
  lookupBookByIsbn,
  lookupDiscogsRelease,
} from '../adapters/catalogLookup.js';
export { exportInventoryCsv, normalizeIsbn, parseInventoryCsv } from '../core/isbn.js';

const DEFAULT_PAIRING_TTL_MINUTES = 15;
const MAX_PAIRING_TTL_MINUTES = 60;
const PAIRING_TOKEN_BYTES = 24;

/**
 * Generates an ephemeral 15-minute phone photo handoff pairing token.
 * Only the SHA-256 hash is stored in PostgreSQL; raw token is returned once for QR rendering.
 */
export async function createPhonePairingToken(
  tx: DbClient,
  itemId: string,
  ttlMinutes = DEFAULT_PAIRING_TTL_MINUTES,
): Promise<{ tokenId: string; rawToken: string; expiresAt: Date }> {
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 1 || ttlMinutes > MAX_PAIRING_TTL_MINUTES) {
    throw new ValidationError(
      `ttlMinutes must be an integer between 1 and ${MAX_PAIRING_TTL_MINUTES}`,
      { ttlMinutes },
    );
  }
  if (!(await lockItemExists(tx, itemId))) {
    throw new NotFoundError('Item', itemId);
  }

  const rawToken = generateOpaqueToken(PAIRING_TOKEN_BYTES);
  const now = new Date();
  const expiresAt = addMinutes(now, ttlMinutes);

  await endActivePairingTokens(tx, itemId);
  const tokenId = await insertPairingToken(tx, {
    itemId,
    tokenHash: sha256Hex(rawToken),
    createdAt: now,
    expiresAt,
  });
  return { tokenId, rawToken, expiresAt };
}

/**
 * Renders an inline SVG QR code for phone photo pairing handoff via `qrcode` (MIT).
 * Restricts URLs strictly to `http:` / `https:` to prevent unsafe URI schemes in rendered QR codes.
 */
export async function renderPairingQrSvg(pairingUrl: string): Promise<string> {
  const parsed = parseHttpUrl(pairingUrl);
  if (!parsed) {
    throw new ValidationError('Invalid pairing URL');
  }
  if (!parsed.isHttp) {
    throw new ValidationError(`Unsupported pairing URL protocol: ${parsed.url.protocol}`);
  }
  return QRCode.toString(parsed.url.toString(), { type: 'svg', margin: 1 });
}
