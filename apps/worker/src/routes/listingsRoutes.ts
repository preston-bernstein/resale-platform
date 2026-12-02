import { type DbPool, withTenantTx } from '#generic/db.js';
import { type createServiceApp, HTTP_STATUS } from '#generic/http.js';
import { type AlertSink, InMemoryAlertSink } from '#generic/ntfy.js';
import {
  completeAndReconcileManualTask,
  crossListItem,
  getManualTaskDetail,
  listManualTasks,
  listSaleConflicts,
  recordExternalSaleAndFanout,
  resolveSaleConflict,
} from '#listings';
import { type AlertLinkConfig, createTenantAlertLinks } from '#product/actionTokens.js';
import {
  COMPLETE_TASK_SCHEMA,
  CROSS_LIST_SCHEMA,
  GET_TASK_SCHEMA,
  LIST_CONFLICTS_SCHEMA,
  LIST_TASKS_SCHEMA,
  MARK_SOLD_SCHEMA,
  RESOLVE_CONFLICT_SCHEMA,
} from './listingsSchemas.js';

export interface ListingsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string };
  alertSink?: AlertSink;
  linkConfig?: AlertLinkConfig;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

function registerTaskRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.get('/api/tasks', { schema: LIST_TASKS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const tasks = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listManualTasks(tx, req.query.status),
      ctx.appRoleOpt,
    );
    return { tasks };
  });

  app.get('/api/tasks/:taskId', { schema: GET_TASK_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const task = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => getManualTaskDetail(tx, req.params.taskId),
      ctx.appRoleOpt,
    );
    return { task };
  });

  app.post('/api/tasks/:taskId/complete', { schema: COMPLETE_TASK_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => completeAndReconcileManualTask(tx, req.params.taskId, req.body?.submittedExternalUrl),
      ctx.appRoleOpt,
    );
  });
}

function registerCrossListAndSaleRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.post('/api/items/:id/cross-list', { schema: CROSS_LIST_SCHEMA }, async (req, reply) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const alertLinks = ctx.linkConfig
      ? createTenantAlertLinks(ctx.linkConfig, tenantId)
      : undefined;
    const result = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) =>
        crossListItem(tx, {
          itemId: req.params.id,
          channels: req.body.channels,
          alertSink: ctx.alertSink,
          alertLinks,
        }),
      ctx.appRoleOpt,
    );
    return reply.code(HTTP_STATUS.CREATED).send(result);
  });

  app.post('/api/items/:id/mark-sold', { schema: MARK_SOLD_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const alertLinks = ctx.linkConfig
      ? createTenantAlertLinks(ctx.linkConfig, tenantId)
      : undefined;
    const sink = ctx.alertSink ?? new InMemoryAlertSink();
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) =>
        recordExternalSaleAndFanout(tx, { itemId: req.params.id, ...req.body }, sink, alertLinks),
      ctx.appRoleOpt,
    );
  });
}

function registerConflictRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.get('/api/conflicts', { schema: LIST_CONFLICTS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const conflicts = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listSaleConflicts(tx, req.query.onlyOpen),
      ctx.appRoleOpt,
    );
    return { conflicts };
  });

  app.post('/api/conflicts/:id/resolve', { schema: RESOLVE_CONFLICT_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => resolveSaleConflict(tx, req.params.id, req.body.resolutionNote),
      ctx.appRoleOpt,
    );
  });
}

export function registerListingsRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  registerTaskRoutes(app, ctx);
  registerCrossListAndSaleRoutes(app, ctx);
  registerConflictRoutes(app, ctx);
}
