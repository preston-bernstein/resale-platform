import { ACCOUNT_ERRORS, listAccountEvents } from '#channels';
import type { createServiceApp } from '#generic/http/http.js';
import { LIST_ACCOUNT_ERRORS_SCHEMA, LIST_ACCOUNT_EVENTS_SCHEMA } from './accountSchemas.js';
import type { ChannelsRoutesContext } from './channelsContext.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerAccountRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.get('/api/account/events', { schema: LIST_ACCOUNT_EVENTS_SCHEMA }, async (req) => ({
    events: await listAccountEvents({
      pool: ctx.pool,
      tenantId: String(req.headers['x-tenant-id']),
    }),
  }));
  app.get('/api/account/errors', { schema: LIST_ACCOUNT_ERRORS_SCHEMA }, () => ({
    errors: Object.entries(ACCOUNT_ERRORS).map(([code, help]) => ({ code, ...help })),
  }));
}
