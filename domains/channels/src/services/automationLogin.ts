import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import type { KeyRing } from '#generic/security/crypto.js';
import { type LoginParams, runAccountForm } from '../automation/accountForm.js';
import type { AutomationReport, DryRunReason, RunMode } from '../core/automationPolicy.js';
import type { AutomatedChannel } from '../core/automationRecipeTypes.js';
import { type AutomationSession, encodeSession } from '../core/automationSession.js';
import { findChannelConnectionRow } from '../repo/tier1AuthRepo.js';
import { openAutomationGate, settleLiveRun } from './automationGate.js';
import { OAuthCredentialManager } from './oauthCredentialStore.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';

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

export type { LoginParams };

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
    const { username, password } = gate.session;
    const outcome = await runAccountForm(params, (_client, recipe) => ({
      steps: recipe.login,
      vars: { username, password },
    }));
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
