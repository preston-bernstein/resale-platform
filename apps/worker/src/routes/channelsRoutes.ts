import {
  getDegradedChannelCount,
  listChannelConnections,
  setChannelAutomationConsent,
  startChannelOAuthConnect,
} from '#channels';
import { type DbPool, withTenantTx } from '#generic/db.js';
import type { createServiceApp } from '#generic/http.js';
import { getListingsDashboardCounts } from '#listings';
import { getNegotiationDashboardCounts } from '#negotiation';
import { buildAppDeepLink } from '#product/actionTokens.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  DASHBOARD_SCHEMA,
  LIST_CHANNELS_SCHEMA,
  SET_CONSENT_SCHEMA,
  START_OAUTH_SCHEMA,
} from './channelsSchemas.js';

export interface ChannelsRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string };
  appPublicUrl?: string;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

function registerDashboardRoute(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.get('/api/dashboard', { schema: DASHBOARD_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      async (tx) => {
        const [listings, negotiation, degradedChannels] = await Promise.all([
          getListingsDashboardCounts(tx),
          getNegotiationDashboardCounts(tx),
          getDegradedChannelCount(tx),
        ]);
        return { ...listings, ...negotiation, degradedChannels };
      },
      ctx.appRoleOpt,
    );
  });
}

function registerListChannelsRoute(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.get('/api/channels', { schema: LIST_CHANNELS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const connections = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listChannelConnections(tx),
      ctx.appRoleOpt,
    );
    const byChannel = new Map(connections.map((c) => [c.channel, c]));
    const entries = Object.entries(CHANNEL_CATALOG) as Array<
      [ChannelId, (typeof CHANNEL_CATALOG)[ChannelId]]
    >;
    const channels = entries.map(([id, entry]) => ({
      id,
      displayName: entry.displayName,
      tier: entry.tier,
      defaultMode: entry.defaultMode,
      bindingMode: entry.bindingMode,
      connection: byChannel.get(id) ?? null,
    }));
    return { channels };
  });
}

function registerChannelActionRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.post('/api/channels/:channel/consent', { schema: SET_CONSENT_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => setChannelAutomationConsent(tx, { channel: req.params.channel, ...req.body }),
      ctx.appRoleOpt,
    );
  });

  app.post('/api/channels/:channel/oauth/start', { schema: START_OAUTH_SCHEMA }, async (req) => {
    const fallbackCallback =
      buildAppDeepLink(ctx.appPublicUrl, `/api/channels/${req.params.channel}/oauth/callback`) ??
      `http://127.0.0.1:8083/api/channels/${req.params.channel}/oauth/callback`;
    return startChannelOAuthConnect({
      channel: req.params.channel,
      callbackUrl: req.body?.callbackUrl ?? fallbackCallback,
      clientId: req.body?.clientId,
    });
  });
}

export function registerChannelsAndDashboardRoutes(
  app: ServiceApp,
  ctx: ChannelsRoutesContext,
): void {
  registerDashboardRoute(app, ctx);
  registerListChannelsRoute(app, ctx);
  registerChannelActionRoutes(app, ctx);
}
