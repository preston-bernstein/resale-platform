import { DomainError } from '#generic/errors.js';
import { ACCOUNT_ERRORS, type AccountErrorHelp } from './accountErrors.js';
import type { StepOutcome } from './automationPolicy.js';

export type AccountFlowKind = 'sign_in' | 'sign_up';
export type AccountState = 'running' | 'needs_user' | 'succeeded' | 'failed';

export interface AccountResult {
  readonly state: AccountState;
  readonly code?: string | undefined;
  readonly message?: string | undefined;
}

export interface FlowOutcome {
  readonly steps: readonly StepOutcome[];
  readonly submitted: boolean;
  readonly dryRun: boolean;
  readonly loggedIn: boolean;
  readonly challenge: boolean;
}

// WHY: a run takes a few sidecar calls of under a minute each. Older than this, nothing runs it.
const STALE_AFTER_MINUTES = 10;
const MS_PER_MINUTE = 60_000;
const STALE_AFTER_MS = STALE_AFTER_MINUTES * MS_PER_MINUTE;

const needsUser = (code: string): AccountResult => ({ state: 'needs_user', code });

/** What a finished browser run means for the account. The first match wins. */
export function flowResult(kind: AccountFlowKind, outcome: FlowOutcome): AccountResult {
  // WHY: a challenge on an early page stops the run before any later page is read.
  if (outcome.challenge || outcome.steps.some((step) => step.challenge)) {
    return needsUser('CHALLENGE');
  }
  if (outcome.steps.some((step) => step.botWall)) return { state: 'failed', code: 'BOT_WALL' };
  const broken = outcome.steps.find((step) => step.outcome === 'failed');
  if (broken)
    return { state: 'failed', code: 'STEP_FAILED', message: `Step "${broken.id}" failed` };
  if (outcome.loggedIn) return { state: 'succeeded' };
  if (outcome.dryRun) return needsUser('DRY_RUN');
  if (kind === 'sign_up' && outcome.submitted) return needsUser('VERIFY_ACCOUNT');
  return { state: 'failed', code: 'LOGIN_NOT_CONFIRMED' };
}

/** A run still marked running long after it started died with its server. */
function settledState(
  event: { state: AccountState; code: string | null; createdAt: Date },
  now: Date,
): { state: AccountState; code: string | null } {
  const stale =
    event.state === 'running' && now.getTime() - event.createdAt.getTime() > STALE_AFTER_MS;
  return stale ? { state: 'failed', code: 'INTERRUPTED' } : event;
}

/** A thrown error as a history entry. Only typed errors keep their message. */
export function failedResult(failure: unknown): AccountResult {
  if (failure instanceof DomainError) {
    return { state: 'failed', code: failure.code, message: failure.message };
  }
  return { state: 'failed', code: 'INTERNAL' };
}

export interface StoredAccountEvent {
  id: number;
  channel: string;
  flow_id: string | null;
  action: string;
  state: AccountState;
  code: string | null;
  message: string | null;
  created_at: Date;
}

export interface AccountEvent {
  id: number;
  channel: string;
  flowId: string | null;
  action: string;
  state: AccountState;
  code: string | null;
  message: string | null;
  title: string | null;
  fix: string | null;
  at: string;
}

function viewEvent(row: StoredAccountEvent, now: Date, open: boolean): AccountEvent {
  const settled = open ? settledState({ ...row, createdAt: row.created_at }, now) : row;
  const help: AccountErrorHelp | undefined = ACCOUNT_ERRORS[settled.code ?? ''];
  return {
    id: row.id,
    channel: row.channel,
    flowId: row.flow_id,
    action: row.action,
    state: settled.state,
    code: settled.code,
    message: row.message,
    title: help?.title ?? null,
    fix: help?.fix ?? null,
    at: row.created_at.toISOString(),
  };
}

/** Adds what to do about each problem. A flow that ended keeps its earlier entries as they were. */
export function viewEvents(rows: readonly StoredAccountEvent[], now: Date): AccountEvent[] {
  const ended = new Set(rows.filter((row) => row.state !== 'running').map((row) => row.flow_id));
  return rows.map((row) => viewEvent(row, now, row.flow_id === null || !ended.has(row.flow_id)));
}
