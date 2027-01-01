import type { Registry } from '@prometheus-io/client';
import type { DestinationStream } from 'pino';
import type { AutomationSettings } from '#channels';
import type { DbPool } from '#generic/db.js';
import { createServiceApp } from '#generic/http/http.js';
import type { AlertSink } from '#generic/ntfy.js';
import { type KeyRing, timingSafeEqualStr } from '#generic/security/crypto.js';
import type { MediaStoragePort } from '#inventory';
import { DB_ROLES } from '#product/coreTypes.js';
import { MARKETPLACE_SECRET_PATTERNS } from '#product/scrub.js';
import { registerNotificationTestRoute, registerSignedActionRoute } from './actionRoutes.js';
import {
  MAX_OPERATOR_BODY_BYTES,
  OPERATOR_OPENAPI_META,
  PUBLIC_OPERATOR_PATHS,
  tenantUuidSchema,
} from './operatorSchemas.js';
import { registerReservationRoutes } from './reservationRoutes.js';
import { registerChannelsAndDashboardRoutes } from './routes/channelsRoutes.js';
import { registerInventoryRoutes } from './routes/inventoryRoutes.js';
import { registerListingsRoutes } from './routes/listingsRoutes.js';
import { registerNegotiationRoutes } from './routes/negotiationRoutes.js';
import { registerPhotoRoutes } from './routes/photoRoutes.js';

export interface OperatorApiOptions {
  useSetLocalRole?: boolean;
  loggerEnabled?: boolean;
  logLevel?: string;
  prettyLogs?: boolean;
  logDestination?: DestinationStream;
  runId?: string | undefined;
  internalProxySecret?: string | undefined;
  actionTokenSecret?: Buffer | undefined;
  alertSink?: AlertSink;
  ntfyTopic?: string;
  appPublicUrl?: string | undefined;
  keyRing?: KeyRing | undefined;
  /** Configured `MASTER_KEY_FILE` path; when set but `keyRing` is absent, `/readyz` reports 503. */
  masterKeyFile?: string | undefined;
  fetchImpl?: typeof fetch;
  mediaStorage?: MediaStoragePort;
  automation?: AutomationSettings | undefined;
  registerMetrics?: (registry: Registry) => void;
}

/**
 * Private LAN/Tailscale-only Operator Action Fastify API.
 * Protected by Authentik forward-auth (+ optional shared proxy secret); exposes `/healthz`, `/readyz`, `/metrics`, and `/openapi.json`.
 */
export async function createOperatorApiApp(pool: DbPool, options: OperatorApiOptions = {}) {
  const app = await createServiceApp({
    service: 'resale-worker',
    bodyLimitBytes: MAX_OPERATOR_BODY_BYTES,
    loggerEnabled: options.loggerEnabled,
    logLevel: options.logLevel,
    prettyLogs: options.prettyLogs,
    logDestination: options.logDestination,
    runId: options.runId,
    logSecretPatterns: MARKETPLACE_SECRET_PATTERNS,
    enableMetrics: true,
    metricsPrefix: 'resale',
    registerMetrics: options.registerMetrics,
    enableOpenApi: true,
    ...OPERATOR_OPENAPI_META,
    readinessCheck: async () => {
      if (options.masterKeyFile && !options.keyRing) {
        throw new Error('MASTER_KEY_FILE is set but the master key did not load');
      }
      await pool.query('SELECT 1');
    },
  });
  registerAllOperatorRoutes(app, pool, options);
  return app;
}

function checkProxySecret(
  headers: Record<string, string | string[] | undefined>,
  expectedSecret?: string,
): boolean {
  if (!expectedSecret) return true;
  const provided = headers['x-internal-proxy-secret'];
  return typeof provided === 'string' && timingSafeEqualStr(provided, expectedSecret);
}

function attachTenantHeaderGuard(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  internalProxySecret?: string,
): void {
  app.addHook('onRequest', async (req, reply) => {
    const routePath = req.routeOptions.url ?? req.url.split('?')[0] ?? '';
    if (PUBLIC_OPERATOR_PATHS.has(routePath)) return;
    if (!checkProxySecret(req.headers, internalProxySecret)) {
      return reply.unauthorized('Invalid or missing X-Internal-Proxy-Secret header');
    }
    const tenantId = req.headers['x-tenant-id'];
    if (typeof tenantId !== 'string' || !tenantId.trim()) {
      return reply.unauthorized('Missing X-Tenant-Id header (Authentik/LAN auth required)');
    }
    if (!tenantUuidSchema.safeParse(tenantId).success) {
      return reply.badRequest('Invalid X-Tenant-Id header (must be a UUID)');
    }
  });
}

function registerAllOperatorRoutes(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  pool: DbPool,
  opts: OperatorApiOptions,
): void {
  const appRoleOpt = opts.useSetLocalRole !== false ? { role: DB_ROLES.APP } : undefined;
  const linkConfig = { appPublicUrl: opts.appPublicUrl, actionTokenSecret: opts.actionTokenSecret };
  attachTenantHeaderGuard(app, opts.internalProxySecret);
  registerReservationRoutes(app, pool, appRoleOpt);
  registerInventoryRoutes(app, { pool, appRoleOpt, mediaStorage: opts.mediaStorage });
  registerPhotoRoutes(app, { pool, appRoleOpt, mediaStorage: opts.mediaStorage });
  registerListingsRoutes(app, { pool, appRoleOpt, alertSink: opts.alertSink, linkConfig });
  registerNegotiationRoutes(app, { pool, appRoleOpt });
  registerChannelsAndDashboardRoutes(app, {
    pool,
    appRoleOpt,
    appPublicUrl: opts.appPublicUrl,
    keyRing: opts.keyRing,
    fetchImpl: opts.fetchImpl,
    automation: opts.automation,
    mediaStorage: opts.mediaStorage,
  });
  const actionCtx = {
    pool,
    appRoleOpt,
    actionTokenSecret: opts.actionTokenSecret,
    alertSink: opts.alertSink,
    ntfyTopic: opts.ntfyTopic,
    appPublicUrl: opts.appPublicUrl,
  };
  registerSignedActionRoute(app, actionCtx);
  registerNotificationTestRoute(app, actionCtx);
}
