import {
  type AutomationSettings,
  type ChannelConnectionSummaryRow,
  type ExternalConnectorSummary,
  getChannelAuthMethod,
  getDegradedChannelCount,
  isAutomatedChannel,
  listChannelConnections,
  listConfiguredAppCredentialChannels,
  listExternalConnectorSummaries,
  setChannelAutomationConsent,
} from '#channels';
import { withTenantTx } from '#generic/db.js';
import type { createServiceApp } from '#generic/http/http.js';
import { getListingsDashboardCounts } from '#listings';
import { getNegotiationDashboardCounts } from '#negotiation';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import { recordAccountHistory } from './accountHistory.js';
import { registerAccountRoutes } from './accountRoutes.js';
import { registerAutomationRoutes } from './automationRoutes.js';
import {
  type ChannelsRoutesContext,
  registerTier1ChannelAuthRoutes,
} from './channelsAuthRoutes.js';
import { DASHBOARD_SCHEMA, LIST_CHANNELS_SCHEMA, SET_CONSENT_SCHEMA } from './channelsSchemas.js';
import { registerExternalConnectorRoutes } from './externalConnectorRoutes.js';

export type { ChannelsRoutesContext };

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerChannelsAndDashboardRoutes(
  app: ServiceApp,
  ctx: ChannelsRoutesContext,
): void {
  recordAccountHistory(app, ctx);
  registerAccountRoutes(app, ctx);
  registerDashboardRoute(app, ctx);
  registerListChannelsRoute(app, ctx);
  registerChannelActionRoutes(app, ctx);
}

function describeAutomation(
  id: ChannelId,
  connection: ChannelConnectionSummaryRow | null,
  settings: AutomationSettings | undefined,
) {
  if (!isAutomatedChannel(id)) return null;
  return {
    recipe: 'unverified' as const,
    sidecarConfigured: Boolean(settings),
    dryRun: settings?.dryRun ?? true,
    // WHY: automated mode can only be switched on through a consent record.
    selectable: Boolean(connection?.has_active_consent),
  };
}

function buildChannelCatalogEntries(
  connections: readonly ChannelConnectionSummaryRow[],
  appCredChannels: readonly ChannelId[],
  connectors: readonly ExternalConnectorSummary[],
  automation: AutomationSettings | undefined,
) {
  const byChannel = new Map(connections.map((c) => [c.channel, c]));
  const connectorByChannel = new Map(connectors.map((c) => [c.channel, c]));
  const configuredApps = new Set(appCredChannels);
  const entries = Object.entries(CHANNEL_CATALOG) as [
    ChannelId,
    (typeof CHANNEL_CATALOG)[ChannelId],
  ][];
  return entries.map(([id, entry]) => {
    const connection = byChannel.get(id) ?? null;
    return {
      id,
      displayName: entry.displayName,
      tier: entry.tier,
      defaultMode: entry.defaultMode,
      executionModes: entry.executionModes,
      automation: describeAutomation(id, connection, automation),
      bindingMode: entry.bindingMode,
      authMethod: getChannelAuthMethod(id),
      hasAppCredentials: configuredApps.has(id),
      hasCredentials: Boolean(connection?.has_credentials),
      externalConnector: connectorByChannel.get(id) ?? null,
      connection,
    };
  });
}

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
    const configured = await withTenantTx(
      ctx.pool,
      tenantId,
      async (tx) => ({
        connections: await listChannelConnections(tx),
        appCredChannels: await listConfiguredAppCredentialChannels(tx),
        connectors: await listExternalConnectorSummaries(tx),
      }),
      ctx.appRoleOpt,
    );
    return {
      channels: buildChannelCatalogEntries(
        configured.connections,
        configured.appCredChannels,
        configured.connectors,
        ctx.automation,
      ),
    };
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
  registerTier1ChannelAuthRoutes(app, ctx);
  registerExternalConnectorRoutes(app, ctx);
  registerAutomationRoutes(app, ctx);
}
