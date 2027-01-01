import type { AutomatedChannel, AutomationOperation, StepAction } from './automationRecipeTypes.js';

export interface RunPolicy {
  /** May fill, click and upload. False means pages are only opened. */
  readonly interact: boolean;
  /** May run the step marked `submit`. */
  readonly submit: boolean;
}

export type RunMode = 'live' | 'dry_run';
export type DryRunReason = 'flag' | 'no_session' | null;

export interface PolicyDecision {
  readonly mode: RunMode;
  readonly reason: DryRunReason;
  readonly policy: RunPolicy;
}

export type StepOutcomeKind =
  'done' | 'planned' | 'skipped_submit' | 'skipped_no_session' | 'skipped_optional' | 'failed';

export interface StepOutcome {
  readonly id: string;
  readonly action: StepAction;
  readonly outcome: StepOutcomeKind;
  readonly httpStatus?: number;
  readonly botWall?: boolean;
  readonly challenge?: boolean;
  readonly selector?: string | undefined;
  /** Typed text. Credential values show as `<redacted>`. */
  readonly value?: string | undefined;
  /** Host and path only. The query string is dropped. */
  readonly url?: string | undefined;
  readonly error?: string;
}

export interface AutomationReport {
  readonly channel: AutomatedChannel;
  readonly operation: AutomationOperation | 'login' | 'probe';
  readonly mode: RunMode;
  readonly reason: DryRunReason;
  readonly steps: readonly StepOutcome[];
  readonly submitted: boolean;
  readonly cleanupFailed: boolean;
  readonly finalUrl?: string | undefined;
}

/**
 * Live only with a session and the dry-run flag off. Without a session the run may open pages
 * and nothing else, whatever the flag says.
 */
export function decideRunPolicy(input: { dryRun: boolean; hasSession: boolean }): PolicyDecision {
  if (!input.hasSession) {
    return { mode: 'dry_run', reason: 'no_session', policy: { interact: false, submit: false } };
  }
  if (input.dryRun) {
    return { mode: 'dry_run', reason: 'flag', policy: { interact: true, submit: false } };
  }
  return { mode: 'live', reason: null, policy: { interact: true, submit: true } };
}

export type StepDisposition = 'run' | 'skip_submit' | 'skip_no_session';

export function stepDisposition(
  step: { action: StepAction; submit: boolean },
  policy: RunPolicy,
): StepDisposition {
  if (step.action !== 'navigate' && !policy.interact) return 'skip_no_session';
  if (step.submit && !policy.submit) return 'skip_submit';
  return 'run';
}
