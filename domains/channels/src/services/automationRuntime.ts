import type { DbPool } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import type { KeyRing } from '#generic/security/crypto.js';
import {
  createSidecarClient,
  type SidecarClient,
  type SidecarProfile,
} from '../automation/sidecarClient.js';
import type { AutomatedChannel } from '../core/automationRecipeTypes.js';

const TENANT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SidecarSettings {
  baseUrl: string;
  token?: string | undefined;
  timeoutMs?: number | undefined;
  fetchImpl?: typeof fetch | undefined;
}

/** Everything the automation services need from the host process. All of it comes from env. */
export interface AutomationRuntime {
  pool: DbPool;
  keyRing?: KeyRing | undefined;
  sidecar: SidecarSettings;
  /** Global dry-run flag. A run without a verified session is a dry run whatever this says. */
  dryRun: boolean;
  /** Directory on the sidecar host that holds one browser profile per tenant and channel. */
  profileRoot: string;
  photos?: ImageStoragePort | undefined;
  sleep?: (ms: number) => Promise<void>;
}

/** The env-derived part of the runtime. The host adds its pool, key ring and photo storage. */
export type AutomationSettings = Pick<AutomationRuntime, 'sidecar' | 'dryRun' | 'profileRoot'>;

export function createRuntimeClient(
  runtime: AutomationRuntime,
  channel: AutomatedChannel,
): SidecarClient {
  return createSidecarClient({ channel, ...runtime.sidecar });
}

/**
 * One persistent browser profile per tenant and marketplace, so a signed-in session survives
 * between runs. The tenant id is checked as a UUID so it cannot climb out of the profile root.
 */
export function profileFor(
  runtime: AutomationRuntime,
  tenantId: string,
  channel: AutomatedChannel,
): SidecarProfile {
  if (!TENANT_ID_PATTERN.test(tenantId)) {
    throw new ValidationError('tenantId must be a UUID to name a browser profile');
  }
  const root = runtime.profileRoot.replace(/\/+$/, '');
  return {
    userDataDir: `${root}/${tenantId.toLowerCase()}/${channel}`,
    namespace: `${channel}-${tenantId.toLowerCase()}`,
  };
}

const locks = new Map<string, Promise<unknown>>();

/**
 * Runs `work` after every earlier call with the same key has finished. A browser profile can
 * only be open in one browser at a time, so runs on one profile must not overlap.
 */
export async function withProfileLock<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const run = previous.then(work, work);
  const tail = run.catch(() => null);
  locks.set(key, tail);
  try {
    return await run;
  } finally {
    if (locks.get(key) === tail) locks.delete(key);
  }
}
