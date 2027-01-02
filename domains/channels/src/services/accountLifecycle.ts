import { randomUUID } from 'node:crypto';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { scrubSecrets } from '#product/scrub.js';
import {
  type LoginParams,
  runAccountSignup,
  type SignupProfile,
} from '../automation/accountForm.js';
import type { AutomationRuntime } from '../automation/automationRuntime.js';
import {
  type AccountEvent,
  type AccountFlowKind,
  type AccountResult,
  failedResult,
  flowResult,
  viewEvents,
} from '../core/accountFlow.js';
import type { AutomatedChannel } from '../core/automationRecipeTypes.js';
import {
  insertAccountEventRow,
  listAccountEventRows,
  type NewAccountEvent,
} from '../repo/accountEventRepo.js';
import { runAutomationLogin, saveAutomationLogin } from './automationLogin.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';
import { setChannelAutomationConsent } from './operatorChannels.js';

const HISTORY_LIMIT = 200;

export interface AccountStore {
  pool: DbPool;
  tenantId: string;
}

export function recordAccountEvent(store: AccountStore, event: NewAccountEvent): Promise<void> {
  const message = event.message === undefined ? undefined : scrubSecrets(event.message);
  return withTenantTx(
    store.pool,
    store.tenantId,
    (tx) => insertAccountEventRow(tx, { ...event, message }),
    APP_TX_OPTIONS,
  );
}

/** The newest events first. */
export async function listAccountEvents(
  store: AccountStore,
  now = new Date(),
): Promise<AccountEvent[]> {
  const rows = await withTenantTx(
    store.pool,
    store.tenantId,
    (tx) => listAccountEventRows(tx, HISTORY_LIMIT),
    APP_TX_OPTIONS,
  );
  return viewEvents(rows, now);
}

export interface StartAccountFlowParams extends SignupProfile {
  runtime: AutomationRuntime;
  tenantId: string;
  channel: AutomatedChannel;
  kind: AccountFlowKind;
}

export interface StartedAccountFlow {
  flowId: string;
  /** Settles when the background run has recorded its last event. */
  done: Promise<void>;
}

/** Consent and the encrypted login are saved first, so a failed run can be retried. */
async function prepare(params: StartAccountFlowParams): Promise<void> {
  const { runtime, tenantId, channel } = params;
  if (!runtime.keyRing) throw new ValidationError('MASTER_KEY_FILE is not configured');
  await withTenantTx(
    runtime.pool,
    tenantId,
    (tx) => setChannelAutomationConsent(tx, { channel, enabled: true }),
    APP_TX_OPTIONS,
  );
  await saveAutomationLogin({
    pool: runtime.pool,
    keyRing: runtime.keyRing,
    tenantId,
    channel,
    username: params.email,
    password: params.password,
  });
}

async function runBrowser(params: StartAccountFlowParams): Promise<AccountResult> {
  const { kind, runtime, tenantId, channel } = params;
  const login: LoginParams = { runtime, tenantId, channel };
  const run =
    kind === 'sign_in' ? await runAutomationLogin(login) : await runAccountSignup(login, params);
  return flowResult(kind, {
    steps: run.report.steps,
    submitted: run.report.submitted,
    dryRun: run.report.mode === 'dry_run',
    loggedIn: run.loggedIn,
    challenge: run.challenge,
  });
}

/** Records the start, then runs the browser in the background and records how it ended. */
export async function startAccountFlow(
  params: StartAccountFlowParams,
): Promise<StartedAccountFlow> {
  await prepare(params);
  const flowId = randomUUID();
  const store = { pool: params.runtime.pool, tenantId: params.tenantId };
  const event = { channel: params.channel, flowId, action: params.kind };
  await recordAccountEvent(store, { ...event, state: 'running' });
  const done = runBrowser(params)
    .catch(failedResult)
    .then((result) => recordAccountEvent(store, { ...event, ...result }));
  return { flowId, done };
}
