import { type DbPool, withTenantTx } from '#generic/db.js';
import { type createServiceApp, HTTP_STATUS } from '#generic/http/http.js';
import {
  createInventoryItem,
  getInventoryItemDetail,
  listInventoryItems,
  listLocations,
  loadItemPhotoBytes,
  lookupBookByIsbn,
  lookupDiscogsRelease,
  type MediaStoragePort,
  updateInventoryItem,
  uploadItemPhoto,
} from '#inventory';
import {
  CATALOG_LOOKUP_SCHEMA,
  CREATE_ITEM_SCHEMA,
  GET_ITEM_SCHEMA,
  GET_MEDIA_SCHEMA,
  LIST_ITEMS_SCHEMA,
  LIST_LOCATIONS_SCHEMA,
  PHOTO_UPLOAD_BODY_LIMIT_BYTES,
  UPDATE_ITEM_SCHEMA,
  UPLOAD_PHOTO_SCHEMA,
} from './inventorySchemas.js';

const DISCOGS_USER_AGENT = 'ResalePlatform/1.0 (+homelab)';

export interface InventoryRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string } | undefined;
  mediaStorage?: MediaStoragePort | undefined;
}

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerInventoryRoutes(app: ServiceApp, ctx: InventoryRoutesContext): void {
  registerItemReadRoutes(app, ctx);
  registerItemWriteRoutes(app, ctx);
  registerUploadPhotoRoute(app, ctx);
  registerGetMediaRoute(app, ctx);
  registerLocationAndLookupRoutes(app, ctx);
}

function registerItemReadRoutes(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.get('/api/items', { schema: LIST_ITEMS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const items = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listInventoryItems(tx, req.query),
      ctx.appRoleOpt,
    );
    return { items };
  });

  app.get('/api/items/:id', { schema: GET_ITEM_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    return withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => getInventoryItemDetail(tx, req.params.id),
      ctx.appRoleOpt,
    );
  });
}

function registerItemWriteRoutes(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.post('/api/items', { schema: CREATE_ITEM_SCHEMA }, async (req, reply) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const item = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => createInventoryItem(tx, req.body),
      ctx.appRoleOpt,
    );
    return reply.code(HTTP_STATUS.CREATED).send({ item });
  });

  app.patch('/api/items/:id', { schema: UPDATE_ITEM_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const item = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => updateInventoryItem(tx, req.params.id, req.body),
      ctx.appRoleOpt,
    );
    return { item };
  });
}

function registerUploadPhotoRoute(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.post(
    '/api/items/:id/photos',
    { schema: UPLOAD_PHOTO_SCHEMA, bodyLimit: PHOTO_UPLOAD_BODY_LIMIT_BYTES },
    async (req, reply) => {
      if (!ctx.mediaStorage) return reply.serviceUnavailable('Media storage is not configured');
      const tenantId = String(req.headers['x-tenant-id']);
      const rawBytes = Buffer.from(req.body.dataBase64, 'base64');
      const storage = ctx.mediaStorage;
      const photo = await withTenantTx(
        ctx.pool,
        tenantId,
        (tx) =>
          uploadItemPhoto(tx, storage, {
            tenantId,
            itemId: req.params.id,
            rawBytes,
            altTag: req.body.altTag,
          }),
        ctx.appRoleOpt,
      );
      return reply.code(HTTP_STATUS.CREATED).send({ photo });
    },
  );
}

function registerGetMediaRoute(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.get('/api/media/:photoId', { schema: GET_MEDIA_SCHEMA }, async (req, reply) => {
    if (!ctx.mediaStorage) return reply.serviceUnavailable('Media storage is not configured');
    const tenantId = String(req.headers['x-tenant-id']);
    const storage = ctx.mediaStorage;
    const loaded = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => loadItemPhotoBytes(tx, storage, req.params.photoId),
      ctx.appRoleOpt,
    );
    return reply
      .header('Content-Type', loaded.mimeType)
      .header('Cache-Control', 'private, max-age=3600')
      .send(loaded.buffer);
  });
}

function registerLocationAndLookupRoutes(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.get('/api/locations', { schema: LIST_LOCATIONS_SCHEMA }, async (req) => {
    const tenantId = String(req.headers['x-tenant-id']);
    const locations = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => listLocations(tx),
      ctx.appRoleOpt,
    );
    return { locations };
  });

  app.get('/api/catalog/lookup', { schema: CATALOG_LOOKUP_SCHEMA }, async (req, reply) => {
    if (req.query.isbn) return { kind: 'book', result: await lookupBookByIsbn(req.query.isbn) };
    if (req.query.discogsReleaseId) {
      return {
        kind: 'discogs',
        result: await lookupDiscogsRelease(req.query.discogsReleaseId, DISCOGS_USER_AGENT),
      };
    }
    return reply.badRequest('Provide either isbn or discogsReleaseId query parameter');
  });
}
