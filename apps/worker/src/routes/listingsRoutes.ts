import { resolveListingExecutionModes } from '#channels';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { type createServiceApp, HTTP_STATUS } from '#generic/http/http.js';
import { type AlertSink, InMemoryAlertSink } from '#generic/ntfy.js';
import {
  completeAndReconcileManualTask,
  crossListItem,
  exportInventoryCsv,
  getManualTaskDetail,
  ingestSaleNotificationEmail,
  listManualTasks,
  listSaleConflicts,
  recordExternalSaleAndFanout,
  resolveSaleConflict,
} from '#listings';
import { type AlertLinkConfig, createTenantAlertLinks } from '#product/actionTokens.js';
import {
  COMPLETE_TASK_SCHEMA,
  CROSS_LIST_SCHEMA,
  EMAIL_SALE_INGEST_SCHEMA,
  EXPORT_CSV_SCHEMA,
  GET_TASK_SCHEMA,
  LIST_CONFLICTS_SCHEMA,
  LIST_TASKS_SCHEMA,
  MARK_SOLD_SCHEMA,
  RESOLVE_CONFLICT_SCHEMA,
} from './listingsSchemas.js';

export interface ListingsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string } | undefined;
  alertSink?: AlertSink | undefined;
  linkConfig?: AlertLinkConfig;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

const tenantLinks = (ctx: ListingsRoutesContext, tenantId: string) =>
  ctx.linkConfig ? createTenantAlertLinks(ctx.linkConfig, tenantId) : undefined;

export function registerListingsRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  registerTaskRoutes(app, ctx);
  registerCrossListAndSaleRoutes(app, ctx);
  registerConflictRoutes(app, ctx);
  registerExportAndEmailSyncRoutes(app, ctx);
}

function registerTaskRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.get('/api/tasks', { schema: LIST_TASKS_SCHEMA }, async (req) => ({
    tasks: await withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => listManualTasks(tx, req.query.status),
      ctx.appRoleOpt,
    ),
  }));

  app.get('/api/tasks/:taskId', { schema: GET_TASK_SCHEMA }, async (req) => ({
    task: await withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => getManualTaskDetail(tx, req.params.taskId),
      ctx.appRoleOpt,
    ),
  }));

  app.post('/api/tasks/:taskId/complete', { schema: COMPLETE_TASK_SCHEMA }, async (req) =>
    withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => completeAndReconcileManualTask(tx, req.params.taskId, req.body?.submittedExternalUrl),
      ctx.appRoleOpt,
    ),
  );
}

function registerCrossListAndSaleRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.post('/api/items/:id/cross-list', { schema: CROSS_LIST_SCHEMA }, async (req, reply) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const result = await withTenantTx(
      ctx.pool,
      tenantId,
      async (tx) =>
        crossListItem(tx, {
          itemId: req.params.id,
          channels: req.body.channels,
          executionModes: await resolveListingExecutionModes(tx),
          alertSink: ctx.alertSink,
          alertLinks: tenantLinks(ctx, tenantId),
        }),
      ctx.appRoleOpt,
    );
    return reply.code(HTTP_STATUS.CREATED).send(result);
  });

  app.post('/api/items/:id/mark-sold', { schema: MARK_SOLD_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const sink = ctx.alertSink ?? new InMemoryAlertSink();
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) =>
        recordExternalSaleAndFanout(
          tx,
          { itemId: req.params.id, ...req.body },
          sink,
          tenantLinks(ctx, tenantId),
        ),
      ctx.appRoleOpt,
    );
  });
}

function registerConflictRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.get('/api/conflicts', { schema: LIST_CONFLICTS_SCHEMA }, async (req) => ({
    conflicts: await withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => listSaleConflicts(tx, req.query.onlyOpen),
      ctx.appRoleOpt,
    ),
  }));

  app.post('/api/conflicts/:id/resolve', { schema: RESOLVE_CONFLICT_SCHEMA }, async (req) =>
    withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => resolveSaleConflict(tx, req.params.id, req.body.resolutionNote),
      ctx.appRoleOpt,
    ),
  );
}

function registerExportAndEmailSyncRoutes(app: ServiceApp, ctx: ListingsRoutesContext): void {
  app.get('/api/listings/export.csv', { schema: EXPORT_CSV_SCHEMA }, async (req, reply) => {
    const { filename, csv } = await withTenantTx(
      ctx.pool,
      String(req.headers['x-tenant-id']),
      (tx) => exportInventoryCsv(tx, req.query),
      ctx.appRoleOpt,
    );
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(csv);
  });

  app.post('/api/listings/email-sale-ingest', { schema: EMAIL_SALE_INGEST_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const sink = ctx.alertSink ?? new InMemoryAlertSink();
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) =>
        ingestSaleNotificationEmail(tx, {
          ...req.body,
          alertSink: sink,
          alertLinks: tenantLinks(ctx, tenantId),
        }),
      ctx.appRoleOpt,
    );
  });
}
