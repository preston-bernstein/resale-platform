import type { KeyRing } from '#generic/crypto.js';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import { defaultSleep } from '../../adapters/automation/operationRunner.js';
import { withSidecarPage } from '../../adapters/automation/sidecarPage.js';
import { runSteps, type StepRunResult } from '../../adapters/automation/stepRunner.js';
import { containsMarker } from '../../core/automation/markers.js';
import { planSteps } from '../../core/automation/planner.js';
import type { AutomationReport, DryRunReason, RunMode } from '../../core/automation/policy.js';
import { AUTOMATION_RECIPES } from '../../core/automation/recipes.js';
import type { AutomatedChannel } from '../../core/automation/recipeTypes.js';
import { type AutomationSession, encodeSession } from '../../core/automation/sessionPayload.js';
import { findChannelConnectionRow } from '../../repo/tier1AuthRepo.js';
import { OAuthCredentialManager } from '../oauthCredentialStore.js';
import { APP_TX_OPTIONS } from '../oauthRefresh.js';
import { openAutomationGate, settleLiveRun } from './automationGate.js';
import {
  type AutomationRuntime,
  createRuntimeClient,
  profileFor,
  withProfileLock,
} from './automationRuntime.js';

export interface SaveAutomationLoginParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: AutomatedChannel;
  username: string;
  password: string;
}

export interface AutomationLoginResult {
  channel: AutomatedChannel;
  mode: RunMode;
  reason: DryRunReason;
  report: AutomationReport;
  loggedIn: boolean;
  challenge: boolean;
}

export interface LoginParams {
  runtime: AutomationRuntime;
  tenantId: string;
  channel: AutomatedChannel;
}

function storeSession(
  pool: DbPool,
  keyRing: KeyRing,
  target: { tenantId: string; connectionId: string },
  session: Omit<AutomationSession, 'v'>,
): Promise<void> {
  return new OAuthCredentialManager(pool, keyRing).storeCredentials({
    ...target,
    authScheme: 'session_cookie',
    payload: { accessToken: encodeSession(session) },
  });
}

/** Stores the marketplace login encrypted with the master key. It is never returned or logged. */
export async function saveAutomationLogin(params: SaveAutomationLoginParams): Promise<void> {
  const conn = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) => findChannelConnectionRow(tx, params.channel, 'production'),
    APP_TX_OPTIONS,
  );
  if (!conn) throw new NotFoundError('ChannelConnection', params.channel, 'CONNECTION_NOT_FOUND');
  await storeSession(
    params.pool,
    params.keyRing,
    { tenantId: params.tenantId, connectionId: conn.id },
    { username: params.username, password: params.password },
  );
}

function loginReport(
  channel: AutomatedChannel,
  submit: boolean,
  run: StepRunResult,
  cleanupFailed: boolean,
): AutomationReport {
  return {
    channel,
    operation: 'login',
    mode: submit ? 'live' : 'dry_run',
    reason: submit ? null : 'flag',
    steps: run.steps,
    submitted: run.submitted,
    cleanupFailed,
  };
}

async function signIn(
  params: LoginParams,
  session: AutomationSession,
  submit: boolean,
): Promise<{ report: AutomationReport; loggedIn: boolean; challenge: boolean }> {
  const { runtime, tenantId, channel } = params;
  const recipe = AUTOMATION_RECIPES[channel];
  const plan = planSteps(recipe, recipe.login, {
    username: session.username,
    password: session.password,
  });
  const client = createRuntimeClient(runtime, channel);
  const profile = profileFor(runtime, tenantId, channel);
  const policy = { interact: true, submit };
  const deps = { client, recipe, policy, photoKeys: [], sleep: runtime.sleep ?? defaultSleep };
  const { value, cleanupFailed } = await withProfileLock(profile.namespace, () =>
    withSidecarPage(client, profile, async (pageId) => {
      const run = await runSteps(deps, pageId, plan);
      return { run, content: run.submitted ? await client.content(pageId) : '' };
    }),
  );
  return {
    report: loginReport(channel, submit, value.run, cleanupFailed),
    loggedIn: containsMarker(value.content, recipe.loggedInMarkers),
    challenge: containsMarker(value.content, recipe.challengeMarkers),
  };
}

/**
 * Signs in once through the sidecar so the browser profile keeps the session. Under the dry-run
 * flag it fills the form and stops before the sign-in click. A captcha or two-factor prompt is
 * reported as `challenge` and the session is not marked verified.
 */
export async function runAutomationLogin(params: LoginParams): Promise<AutomationLoginResult> {
  const { runtime, tenantId, channel } = params;
  if (!runtime.keyRing) throw new ValidationError('MASTER_KEY_FILE is not configured');
  const gate = await openAutomationGate(runtime, { tenantId, channel });
  if (!gate.session) throw new NotFoundError('AutomationLogin', channel, 'LOGIN_NOT_SAVED');
  const live = !runtime.dryRun;
  const settle = {
    tenantId,
    channel,
    connectionId: gate.connectionId,
    operation: 'create',
  } as const;
  try {
    const outcome = await signIn(params, gate.session, live);
    if (outcome.loggedIn) {
      const verifiedAt = new Date().toISOString();
      const target = { tenantId, connectionId: gate.connectionId };
      await storeSession(runtime.pool, runtime.keyRing, target, { ...gate.session, verifiedAt });
    }
    if (live) await settleLiveRun(runtime, { ...settle, submittedOperations: [] });
    return { channel, mode: outcome.report.mode, reason: outcome.report.reason, ...outcome };
  } catch (failure) {
    if (live) await settleLiveRun(runtime, { ...settle, submittedOperations: [], failure });
    throw failure;
  }
}
