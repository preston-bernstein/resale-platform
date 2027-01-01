import { failedResult, recordAccountEvent } from '#channels';
import { HTTP_STATUS } from '#generic/errors.js';
import type { createServiceApp } from '#generic/http/http.js';
import type { ChannelsRoutesContext } from './channelsContext.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

/** The account operations that belong in the history, by operationId. */
const TRACKED_ACTIONS: Readonly<Record<string, string>> = {
  setChannelAutomationConsent: 'consent',
  connectChannelPat: 'token',
  saveChannelAppCredentials: 'app_credentials',
  startChannelOAuth: 'oauth_start',
  completeChannelOAuth: 'oauth',
  testChannelConnection: 'test',
  saveExternalConnector: 'bridge_save',
  deleteExternalConnector: 'bridge_remove',
  testExternalConnector: 'bridge_test',
  saveChannelAutomationLogin: 'save_login',
  runChannelAutomationLogin: 'sign_in',
};

interface Tracked {
  headers: Record<string, unknown>;
  params: unknown;
  routeOptions: { schema?: unknown };
  log: { error: (details: object, message: string) => void };
}

async function note(
  ctx: ChannelsRoutesContext,
  req: Tracked,
  result: ReturnType<typeof failedResult> | { state: 'succeeded' },
): Promise<void> {
  const { operationId = '' } = (req.routeOptions.schema ?? {}) as { operationId?: string };
  const action = TRACKED_ACTIONS[operationId];
  const { channel } = (req.params ?? {}) as { channel?: string };
  const tenantId = req.headers['x-tenant-id'];
  if (!action || !channel || typeof tenantId !== 'string') return;
  try {
    await recordAccountEvent({ pool: ctx.pool, tenantId }, { channel, action, ...result });
  } catch (err) {
    // WHY: a history entry that cannot be written must not fail the operation it describes.
    req.log.error({ err, action, channel }, 'account event not recorded');
  }
}

/** A test can answer 200 and still say it failed. */
function replyResult(payload: unknown) {
  const { ok, error } = (payload ?? {}) as { ok?: unknown; error?: unknown };
  if (ok !== false) return { state: 'succeeded' as const };
  const message = typeof error === 'string' ? error : undefined;
  return { state: 'failed' as const, code: 'CONNECTION_TEST_FAILED', message };
}

/** Records every tracked account operation, so no route has to remember to. */
export function recordAccountHistory(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.addHook('preSerialization', async (req, reply, payload) => {
    if (reply.statusCode < HTTP_STATUS.BAD_REQUEST) await note(ctx, req, replyResult(payload));
    return payload;
  });
  app.addHook('onError', async (req, _reply, error) => {
    await note(ctx, req, failedResult(error));
  });
}
