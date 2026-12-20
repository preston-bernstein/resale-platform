import { fileTypeFromBuffer } from 'file-type';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import { type PlannedStep, redactStep } from '../../core/automation/planner.js';
import type { RunPolicy, StepOutcome } from '../../core/automation/policy.js';
import type { AutomationRecipe } from '../../core/automation/recipeTypes.js';
import { ConnectorPlatformError, ConnectorRateLimitedError } from '../../core/errors.js';
import type { SidecarClient, SidecarFile } from './sidecarClient.js';

const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_ERROR_FLOOR = 400;
const BLOCKED_RETRY_MS = 3_600_000;

export interface StepRunDeps {
  client: SidecarClient;
  recipe: AutomationRecipe;
  policy: RunPolicy;
  photos?: ImageStoragePort;
  photoKeys: readonly string[];
  sleep: (ms: number) => Promise<void>;
}

export const hostAndPath = (raw: string): string => {
  const url = new URL(raw);
  return `${url.origin}${url.pathname}`;
};

export async function loadPhotos(deps: StepRunDeps): Promise<SidecarFile[]> {
  if (deps.photoKeys.length === 0) throw new ValidationError('At least one photo is required');
  if (!deps.photos) throw new ValidationError('No photo storage is configured for automation');
  const files: SidecarFile[] = [];
  for (const [index, key] of deps.photoKeys.entries()) {
    const bytes = await deps.photos.get(key);
    if (!bytes) throw new NotFoundError('Photo', key, 'PHOTO_NOT_FOUND');
    const type = await fileTypeFromBuffer(bytes);
    const mimeType = type?.mime ?? 'application/octet-stream';
    files.push({ name: `photo-${index + 1}.${type?.ext ?? 'bin'}`, mimeType, bytes });
  }
  return files;
}

export function blockerFor(deps: StepRunDeps, outcome: StepOutcome): Error | undefined {
  const channel = deps.recipe.channel;
  if (outcome.httpStatus === HTTP_TOO_MANY_REQUESTS) {
    return new ConnectorRateLimitedError(channel, BLOCKED_RETRY_MS);
  }
  if (outcome.botWall || outcome.challenge) {
    return new ConnectorPlatformError(
      channel,
      'BOT_WALL',
      'marketplace served a bot wall or challenge',
    );
  }
  const status = outcome.httpStatus ?? 0;
  if (status >= HTTP_ERROR_FLOOR) {
    return new ConnectorPlatformError(
      channel,
      `HTTP_${status}`,
      'marketplace answered an error status',
    );
  }
  return undefined;
}

export function describeStep(step: PlannedStep, outcome: StepOutcome['outcome']): StepOutcome {
  const safe = redactStep(step);
  return {
    id: step.id,
    action: step.action,
    outcome,
    selector: safe.selector,
    value: safe.value,
    url: safe.url,
  };
}
