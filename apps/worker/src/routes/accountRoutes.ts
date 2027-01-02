import {
  ACCOUNT_ERRORS,
  ConnectorNotConfiguredError,
  isAutomatedChannel,
  listAccountEvents,
  startAccountFlow,
} from '#channels';
import { HTTP_STATUS, ValidationError } from '#generic/errors.js';
import type { createServiceApp } from '#generic/http/http.js';
import {
  LIST_ACCOUNT_ERRORS_SCHEMA,
  LIST_ACCOUNT_EVENTS_SCHEMA,
  START_ACCOUNT_FLOW_SCHEMA,
} from './accountSchemas.js';
import type { ChannelsRoutesContext } from './channelsContext.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerAccountRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  registerFlowRoute(app, ctx);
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

function registerFlowRoute(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post(
    '/api/channels/:channel/account/flows',
    { schema: START_ACCOUNT_FLOW_SCHEMA },
    async (req, reply) => {
      const { channel } = req.params;
      if (!isAutomatedChannel(channel)) throw new ValidationError(`${channel} has no automation`);
      if (!ctx.automation) throw new ConnectorNotConfiguredError(channel, 'STEALTH_SIDECAR_URL');
      const { kind, email, password, username, firstName, lastName } = req.body;
      const { flowId, done } = await startAccountFlow({
        kind,
        email,
        password,
        username,
        firstName,
        lastName,
        channel,
        tenantId: String(req.headers['x-tenant-id']),
        runtime: {
          pool: ctx.pool,
          keyRing: ctx.keyRing,
          ...ctx.automation,
          sidecar: { ...ctx.automation.sidecar, fetchImpl: ctx.fetchImpl },
        },
      });
      done.catch((err: unknown) => req.log.error({ err, flowId }, 'account flow not recorded'));
      return reply.code(HTTP_STATUS.ACCEPTED).send({ flowId });
    },
  );
}
