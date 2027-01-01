import { type DbPool, isPgErrorCode, PG_ERROR_CODES, withTenantTx } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import { type createServiceApp, HTTP_STATUS } from '#generic/http/http.js';
import { releaseLocalPickupReservation, startLocalPickupReservation } from '#negotiation';
import { LOCAL_PICKUP_ROUTE_SCHEMA, RELEASE_RESERVATION_ROUTE_SCHEMA } from './operatorSchemas.js';

export function registerReservationRoutes(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  pool: DbPool,
  appRoleOpt?: { role: string },
): void {
  registerLocalPickupRoute(app, pool, appRoleOpt);
  registerReleaseReservationRoute(app, pool, appRoleOpt);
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
      throw new ConflictError(
        'Item already has an active reservation',
        'RESERVATION_CONFLICT',
        undefined,
        err,
      );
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
