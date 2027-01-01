import { type DbPool, withTenantTx } from '#generic/db.js';
import type { createServiceApp } from '#generic/http/http.js';
import {
  getOfferThreadDetail,
  listActiveOffers,
  listReservations,
  respondToOfferThread,
} from '#negotiation';
import {
  GET_OFFER_SCHEMA,
  LIST_OFFERS_SCHEMA,
  LIST_RESERVATIONS_SCHEMA,
  RESPOND_OFFER_SCHEMA,
} from './negotiationSchemas.js';

export interface NegotiationRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string } | undefined;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerNegotiationRoutes(app: ServiceApp, ctx: NegotiationRoutesContext): void {
  registerOfferRoutes(app, ctx);
  app.get('/api/reservations', { schema: LIST_RESERVATIONS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const reservations = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listReservations(tx, req.query.onlyActive),
      ctx.appRoleOpt,
    );
    return { reservations };
  });
}

function registerOfferRoutes(app: ServiceApp, ctx: NegotiationRoutesContext): void {
  app.get('/api/offers', { schema: LIST_OFFERS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const offers = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listActiveOffers(tx, req.query.onlyActive),
      ctx.appRoleOpt,
    );
    return { offers };
  });

  app.get('/api/offers/:threadId', { schema: GET_OFFER_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => getOfferThreadDetail(tx, req.params.threadId),
      ctx.appRoleOpt,
    );
  });

  app.post('/api/offers/:threadId/respond', { schema: RESPOND_OFFER_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => respondToOfferThread(tx, { threadId: req.params.threadId, ...req.body }),
      ctx.appRoleOpt,
    );
  });
}
