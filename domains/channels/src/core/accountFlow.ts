import { DomainError } from '#generic/errors.js';
import { ACCOUNT_ERRORS, type AccountErrorHelp } from './accountErrors.js';

export type AccountState = 'running' | 'needs_user' | 'succeeded' | 'failed';

export interface AccountResult {
  readonly state: AccountState;
  readonly code?: string | undefined;
  readonly message?: string | undefined;
}

// WHY: a run takes a few sidecar calls of under a minute each. Older than this, nothing runs it.
const STALE_AFTER_MINUTES = 10;
const MS_PER_MINUTE = 60_000;
const STALE_AFTER_MS = STALE_AFTER_MINUTES * MS_PER_MINUTE;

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
