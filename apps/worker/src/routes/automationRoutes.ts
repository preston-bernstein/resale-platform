import {
  type AutomatedChannel,
  type AutomationRuntime,
  ConnectorNotConfiguredError,
  runAutomationDryRun,
  runAutomationLogin,
  runAutomationProbe,
  saveAutomationLogin,
} from '#channels';
import { ValidationError } from '#generic/errors.js';
import type { createServiceApp } from '#generic/http/http.js';
import { runFacebookInboxSync } from '../facebookInboxSync.js';
import {
  DRY_RUN_AUTOMATION_SCHEMA,
  PROBE_AUTOMATION_SCHEMA,
  RUN_AUTOMATION_LOGIN_SCHEMA,
  SAVE_AUTOMATION_LOGIN_SCHEMA,
  SYNC_FACEBOOK_INBOX_SCHEMA,
} from './automationSchemas.js';
import type { ChannelsRoutesContext } from './channelsContext.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

const tenantOf = (headers: Record<string, unknown>): string => String(headers['x-tenant-id']);

export function registerAutomationRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  registerLoginRoutes(app, ctx);
  registerRunRoutes(app, ctx);
  app.post(
    '/api/channels/fb_marketplace/automation/inbox/sync',
    { schema: SYNC_FACEBOOK_INBOX_SCHEMA },
    async (req) =>
      runFacebookInboxSync({
        runtime: runtimeFor(ctx, 'fb_marketplace'),
        tenantId: tenantOf(req.headers),
      }),
  );
}

function runtimeFor(ctx: ChannelsRoutesContext, channel: AutomatedChannel) {
  if (!ctx.automation) throw new ConnectorNotConfiguredError(channel, 'STEALTH_SIDECAR_URL');
  const runtime: AutomationRuntime = {
    pool: ctx.pool,
    keyRing: ctx.keyRing,
    photos: ctx.mediaStorage,
    ...ctx.automation,
    sidecar: { ...ctx.automation.sidecar, fetchImpl: ctx.fetchImpl },
  };
  return runtime;
}

function registerLoginRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.put(
    '/api/channels/:channel/automation/login',
    { schema: SAVE_AUTOMATION_LOGIN_SCHEMA },
    async (req) => {
      if (!ctx.keyRing) throw new ValidationError('MASTER_KEY_FILE is not configured');
      await saveAutomationLogin({
        pool: ctx.pool,
        keyRing: ctx.keyRing,
        tenantId: tenantOf(req.headers),
        channel: req.params.channel,
        ...req.body,
      });
      return { stored: true };
    },
  );

  app.post(
    '/api/channels/:channel/automation/login',
    { schema: RUN_AUTOMATION_LOGIN_SCHEMA },
    async (req) =>
      runAutomationLogin({
        runtime: runtimeFor(ctx, req.params.channel),
        tenantId: tenantOf(req.headers),
        channel: req.params.channel,
      }),
  );
}

function registerRunRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post(
    '/api/channels/:channel/automation/probe',
    { schema: PROBE_AUTOMATION_SCHEMA },
    async (req) =>
      runAutomationProbe({
        runtime: runtimeFor(ctx, req.params.channel),
        channel: req.params.channel,
      }),
  );

  app.post(
    '/api/channels/:channel/automation/dry-run',
    { schema: DRY_RUN_AUTOMATION_SCHEMA },
    async (req) =>
      runAutomationDryRun({
        runtime: runtimeFor(ctx, req.params.channel),
        tenantId: tenantOf(req.headers),
        channel: req.params.channel,
        request: { kind: 'create', payload: req.body },
      }),
  );
}
