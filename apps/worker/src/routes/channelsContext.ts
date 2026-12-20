import type { AutomationSettings } from '#channels';
import type { KeyRing } from '#generic/crypto.js';
import type { DbPool } from '#generic/db.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';

export interface ChannelsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string };
  appPublicUrl?: string;
  keyRing?: KeyRing;
  fetchImpl?: typeof fetch;
  /** Sidecar-backed automation. Absent when `STEALTH_SIDECAR_URL` is not set. */
  automation?: AutomationSettings;
  mediaStorage?: ImageStoragePort;
}
