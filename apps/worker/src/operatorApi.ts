import type { Registry } from '@prometheus-io/client';
import type { DestinationStream } from 'pino';
import { timingSafeEqualStr } from '#generic/crypto.js';
import { type DbPool, isPgErrorCode, PG_ERROR_CODES, withTenantTx } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import { createServiceApp, HTTP_STATUS } from '#generic/http.js';
import { releaseLocalPickupReservation, startLocalPickupReservation } from '#negotiation';
import { DB_ROLES } from '#product/coreTypes.js';
import {
  LOCAL_PICKUP_ROUTE_SCHEMA,
  MAX_OPERATOR_BODY_BYTES,
  OPERATOR_OPENAPI_META,
  PUBLIC_OPERATOR_PATHS,
  RELEASE_RESERVATION_ROUTE_SCHEMA,
  tenantUuidSchema,
} from './operatorSchemas.js';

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

async function createLocalPickupInTx(
  pool: DbPool,
  tenantId: string,
  body: Parameters<typeof startLocalPickupReservation>[1],
  appRoleOpt?: { role: string },
) {
  try {
    return await withTenantTx(
      pool,
      tenantId,
      (tx) => startLocalPickupReservation(tx, body),
      appRoleOpt,
    );
  } catch (err) {
    if (isPgErrorCode(err, PG_ERROR_CODES.UNIQUE_VIOLATION)) {
      throw new ConflictError('Item already has an active reservation', 'RESERVATION_CONFLICT');
    }
    throw err;
  }
}

function registerLocalPickupRoute(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  pool: DbPool,
  appRoleOpt?: { role: string },
): void {
  app.post(
    '/api/reservations/local-pickup',
    { schema: LOCAL_PICKUP_ROUTE_SCHEMA },
    async (req, reply) => {
      const tenantId = String(req.headers['x-tenant-id']);
      const result = await createLocalPickupInTx(pool, tenantId, req.body, appRoleOpt);
      req.log.info(
        {
          event: 'operator.reservation.created',
          tenant_id: tenantId,
          item_id: req.body.itemId,
          reservation_id: result.reservationId,
        },
        'local pickup reservation created',
      );
      return reply.code(HTTP_STATUS.CREATED).send(result);
    },
  );
}

function registerReleaseReservationRoute(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  pool: DbPool,
  appRoleOpt?: { role: string },
): void {
  app.post(
    '/api/reservations/:reservationId/release',
    { schema: RELEASE_RESERVATION_ROUTE_SCHEMA },
    async (req, reply) => {
      const tenantId = String(req.headers['x-tenant-id']);
      const result = await withTenantTx(
        pool,
        tenantId,
        (tx) => releaseLocalPickupReservation(tx, req.params.reservationId, 'released'),
        appRoleOpt,
      );
      req.log.info(
        {
          event: 'operator.reservation.released',
          tenant_id: tenantId,
          reservation_id: req.params.reservationId,
        },
        'local pickup reservation released',
      );
      return reply.code(HTTP_STATUS.OK).send(result);
    },
  );
}

/**
 * Private LAN/Tailscale-only Operator Action Fastify API (Prickles A5 Thin Handler).
 * Protected by Authentik forward-auth (+ optional shared proxy secret); exposes `/healthz`, `/readyz`, `/metrics`, and `/openapi.json`.
 */
export async function createOperatorApiApp(
  pool: DbPool,
  options?: {
    useSetLocalRole?: boolean;
    loggerEnabled?: boolean;
    logLevel?: string;
    prettyLogs?: boolean;
    logDestination?: DestinationStream;
    internalProxySecret?: string;
    registerMetrics?: (registry: Registry) => void;
  },
) {
  const appRoleOpt = options?.useSetLocalRole !== false ? { role: DB_ROLES.APP } : undefined;
  const app = await createServiceApp({
    service: 'resale-worker',
    bodyLimitBytes: MAX_OPERATOR_BODY_BYTES,
    loggerEnabled: options?.loggerEnabled,
    logLevel: options?.logLevel,
    prettyLogs: options?.prettyLogs,
    logDestination: options?.logDestination,
    enableMetrics: true,
    metricsPrefix: 'resale',
    registerMetrics: options?.registerMetrics,
    enableOpenApi: true,
    ...OPERATOR_OPENAPI_META,
    readinessCheck: () => pool.query('SELECT 1').then(() => {}),
  });
  attachTenantHeaderGuard(app, options?.internalProxySecret);
  registerLocalPickupRoute(app, pool, appRoleOpt);
  registerReleaseReservationRoute(app, pool, appRoleOpt);
  return app;
}
