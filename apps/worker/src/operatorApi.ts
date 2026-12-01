import { timingSafeEqualStr } from '#generic/crypto.js';
import { type DbPool, isPgErrorCode, PG_ERROR_CODES, withTenantTx } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import { createServiceApp, HTTP_STATUS } from '#generic/http.js';
import { releaseLocalPickupReservation, startLocalPickupReservation } from '#negotiation';
import { DB_ROLES } from '#product/coreTypes.js';
import {
  LOCAL_PICKUP_ROUTE_SCHEMA,
  OPERATOR_OPENAPI_META,
  RELEASE_RESERVATION_ROUTE_SCHEMA,
  tenantUuidSchema,
} from './operatorSchemas.js';

const MAX_OPERATOR_BODY_BYTES = 65_536;
const PUBLIC_OPERATOR_PATHS: ReadonlySet<string> = new Set([
  '/healthz',
  '/readyz',
  '/metrics',
  '/openapi.json',
]);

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
      try {
        const result = await withTenantTx(
          pool,
          tenantId,
          (tx) => startLocalPickupReservation(tx, req.body),
          appRoleOpt,
        );
        return await reply.code(HTTP_STATUS.CREATED).send(result);
      } catch (err) {
        if (isPgErrorCode(err, PG_ERROR_CODES.UNIQUE_VIOLATION)) {
          throw new ConflictError('Item already has an active reservation', 'RESERVATION_CONFLICT');
        }
        throw err;
      }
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
    internalProxySecret?: string;
  },
) {
  const appRoleOpt = options?.useSetLocalRole !== false ? { role: DB_ROLES.APP } : undefined;
  const app = await createServiceApp({
    service: 'resale-worker',
    bodyLimitBytes: MAX_OPERATOR_BODY_BYTES,
    loggerEnabled: options?.loggerEnabled,
    logLevel: options?.logLevel,
    enableMetrics: true,
    metricsPrefix: 'resale',
    enableOpenApi: true,
    ...OPERATOR_OPENAPI_META,
    readinessCheck: () => pool.query('SELECT 1').then(() => {}),
  });
  attachTenantHeaderGuard(app, options?.internalProxySecret);
  registerLocalPickupRoute(app, pool, appRoleOpt);
  registerReleaseReservationRoute(app, pool, appRoleOpt);
  return app;
}
