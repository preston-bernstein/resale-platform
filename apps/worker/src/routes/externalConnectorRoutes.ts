import { deleteExternalConnector, saveExternalConnector, testExternalConnector } from '#channels';
import { ValidationError } from '#generic/errors.js';
import type { createServiceApp } from '#generic/http/http.js';
import type { KeyRing } from '#generic/security/crypto.js';
import type { ChannelsRoutesContext } from './channelsContext.js';
import {
  DELETE_CONNECTOR_SCHEMA,
  SAVE_CONNECTOR_SCHEMA,
  TEST_CONNECTOR_SCHEMA,
} from './channelsSchemas.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerExternalConnectorRoutes(app: ServiceApp, ctx: ChannelsRoutesContext): void {
  app.put('/api/channels/:channel/connector', { schema: SAVE_CONNECTOR_SCHEMA }, async (req) =>
    saveExternalConnector({
      pool: ctx.pool,
      keyRing: requireKeyRing(ctx.keyRing),
      tenantId: String(req.headers['x-tenant-id']),
      channel: req.params.channel,
      ...req.body,
    }),
  );

  app.delete('/api/channels/:channel/connector', { schema: DELETE_CONNECTOR_SCHEMA }, async (req) =>
    deleteExternalConnector({
      pool: ctx.pool,
      tenantId: String(req.headers['x-tenant-id']),
      channel: req.params.channel,
    }),
  );

  app.post(
    '/api/channels/:channel/connector/test',
    { schema: TEST_CONNECTOR_SCHEMA },
    async (req) =>
      testExternalConnector({
        pool: ctx.pool,
        keyRing: requireKeyRing(ctx.keyRing),
        tenantId: String(req.headers['x-tenant-id']),
        channel: req.params.channel,
        fetchImpl: ctx.fetchImpl,
      }),
  );
}

function requireKeyRing(keyRing?: KeyRing): KeyRing {
  if (!keyRing) {
    throw new ValidationError(
      'MASTER_KEY_FILE is not configured; connector storage is unavailable',
    );
  }
  return keyRing;
}
