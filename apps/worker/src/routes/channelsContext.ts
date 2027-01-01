import type { AutomationSettings } from '#channels';
import type { DbPool } from '#generic/db.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import type { KeyRing } from '#generic/security/crypto.js';

export interface ChannelsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string } | undefined;
  appPublicUrl?: string | undefined;
  keyRing?: KeyRing | undefined;
  fetchImpl?: typeof fetch | undefined;
  /** Sidecar-backed automation. Absent when `STEALTH_SIDECAR_URL` is not set. */
  automation?: AutomationSettings | undefined;
  mediaStorage?: ImageStoragePort | undefined;
}
