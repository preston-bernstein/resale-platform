import {
  completeChannelOAuth,
  connectChannelPat,
  saveChannelAppCredentials,
  startChannelOAuthConnect,
  startPersistedOAuthConnect,
  testChannelConnection,
} from '#channels';
import type { KeyRing } from '#generic/crypto.js';
import type { DbPool } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import type { createServiceApp } from '#generic/http.js';
import { buildAppDeepLink } from '#product/actionTokens.js';
import {
  COMPLETE_OAUTH_SCHEMA,
  CONNECT_PAT_SCHEMA,
  OAUTH_CALLBACK_SCHEMA,
  SAVE_APP_CREDENTIALS_SCHEMA,
  START_OAUTH_SCHEMA,
  TEST_CONNECTION_SCHEMA,
} from './channelsSchemas.js';

export interface ChannelsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string };
  appPublicUrl?: string;
  keyRing?: KeyRing;
  fetchImpl?: typeof fetch;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

function requireKeyRing(keyRing?: KeyRing): KeyRing {
  if (!keyRing) {
    throw new ValidationError('MASTER_KEY_FILE is not configured; Tier-1 auth is unavailable');
  }
  return keyRing;
}

function defaultCallback(appPublicUrl: string | undefined, channel: string): string {
  return (
    buildAppDeepLink(appPublicUrl, `/api/channels/${channel}/oauth/callback`) ??
    `http://127.0.0.1:8083/api/channels/${channel}/oauth/callback`
  );
}

function registerPatAndAppRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post('/api/channels/:channel/pat', { schema: CONNECT_PAT_SCHEMA }, async (req) =>
    connectChannelPat({
      pool: ctx.pool,
      keyRing: requireKeyRing(ctx.keyRing),
      tenantId: String(req.headers['x-tenant-id']),
      channel: req.params.channel,
      ...req.body,
    }),
  );

  app.put(
    '/api/channels/:channel/app-credentials',
    { schema: SAVE_APP_CREDENTIALS_SCHEMA },
    async (req) => {
      const { environment, ...config } = req.body;
      return saveChannelAppCredentials({
        pool: ctx.pool,
        keyRing: requireKeyRing(ctx.keyRing),
        tenantId: String(req.headers['x-tenant-id']),
        channel: req.params.channel,
        environment,
        config,
      });
    },
  );
}

function registerOAuthStartRoute(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post('/api/channels/:channel/oauth/start', { schema: START_OAUTH_SCHEMA }, async (req) => {
    const callbackUrl =
      req.body?.callbackUrl ?? defaultCallback(ctx.appPublicUrl, req.params.channel);
    if (!ctx.keyRing) {
      return startChannelOAuthConnect({
        channel: req.params.channel,
        callbackUrl,
        clientId: req.body?.clientId,
      });
    }
    return startPersistedOAuthConnect({
      pool: ctx.pool,
      keyRing: ctx.keyRing,
      tenantId: String(req.headers['x-tenant-id']),
      channel: req.params.channel,
      environment: req.body?.environment,
      callbackUrl,
      clientId: req.body?.clientId,
    });
  });
}

function registerOAuthCompleteAndTestRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post(
    '/api/channels/:channel/oauth/complete',
    { schema: COMPLETE_OAUTH_SCHEMA },
    async (req) =>
      completeChannelOAuth({
        pool: ctx.pool,
        keyRing: requireKeyRing(ctx.keyRing),
        tenantId: String(req.headers['x-tenant-id']),
        channel: req.params.channel,
        ...req.body,
        fetchImpl: ctx.fetchImpl,
      }),
  );

  app.post('/api/channels/:channel/test', { schema: TEST_CONNECTION_SCHEMA }, async (req) =>
    testChannelConnection({
      pool: ctx.pool,
      keyRing: requireKeyRing(ctx.keyRing),
      tenantId: String(req.headers['x-tenant-id']),
      channel: req.params.channel,
      environment: req.body?.environment,
      fetchImpl: ctx.fetchImpl,
    }),
  );
}

function registerOAuthCallbackRoute(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.get(
    '/api/channels/:channel/oauth/callback',
    { schema: OAUTH_CALLBACK_SCHEMA },
    async (req, reply) => {
      if (req.query.error) {
        const desc = req.query.error_description;
        throw new ValidationError(
          `Marketplace OAuth error (${desc ? `${req.query.error}: ${desc}` : req.query.error})`,
        );
      }
      const result = await completeChannelOAuth({
        pool: ctx.pool,
        keyRing: requireKeyRing(ctx.keyRing),
        tenantId: String(req.headers['x-tenant-id']),
        channel: req.params.channel,
        code: req.query.code,
        state: req.query.state,
        fetchImpl: ctx.fetchImpl,
      });
      if (String(req.headers['accept'] ?? '').includes('application/json')) return result;
      const target =
        buildAppDeepLink(ctx.appPublicUrl, `/channels/${req.params.channel}?connected=1`) ??
        `/channels/${req.params.channel}?connected=1`;
      return reply.redirect(target);
    },
  );
}

export function registerTier1ChannelAuthRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  registerPatAndAppRoutes(app, ctx);
  registerOAuthStartRoute(app, ctx);
  registerOAuthCompleteAndTestRoutes(app, ctx);
  registerOAuthCallbackRoute(app, ctx);
}
