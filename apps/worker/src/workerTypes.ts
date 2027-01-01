import type { AutomationSettings } from '#channels';
import type { DbPool } from '#generic/db.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import type { KeyRing } from '#generic/security/crypto.js';
import type { AlertLinkConfig } from '#product/actionTokens.js';

export interface WorkerPools {
  appPool: DbPool;
  dispatcherPool: DbPool;
  useSetLocalRole?: boolean;
}

export interface WorkerAutomation {
  settings: AutomationSettings;
  keyRing?: KeyRing | undefined;
  photos?: ImageStoragePort | undefined;
}

export type WorkerTickOptions = AlertLinkConfig & { automation?: WorkerAutomation | undefined };
