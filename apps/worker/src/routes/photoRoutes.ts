import { withTenantTx } from '#generic/db.js';
import type { createServiceApp } from '#generic/http/http.js';
import { deleteItemPhoto, editItemPhoto } from '#inventory';
import type { InventoryRoutesContext } from './inventoryRoutes.js';
import { DELETE_PHOTO_SCHEMA, EDIT_PHOTO_SCHEMA } from './photoSchemas.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

export function registerPhotoRoutes(app: ServiceApp, ctx: InventoryRoutesContext): void {
  app.post('/api/photos/:photoId/edit', { schema: EDIT_PHOTO_SCHEMA }, async (req, reply) => {
    const storage = ctx.mediaStorage;
    if (!storage) return reply.serviceUnavailable('Media storage is not configured');
    const tenantId = String(req.headers['x-tenant-id']);
    const photo = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => editItemPhoto(tx, storage, req.params.photoId, req.body),
      ctx.appRoleOpt,
    );
    return { photo };
  });

  app.delete('/api/photos/:photoId', { schema: DELETE_PHOTO_SCHEMA }, async (req, reply) => {
    const storage = ctx.mediaStorage;
    if (!storage) return reply.serviceUnavailable('Media storage is not configured');
    const tenantId = String(req.headers['x-tenant-id']);
    const keys = await withTenantTx(
      ctx.pool,
      tenantId,
      (tx) => deleteItemPhoto(tx, req.params.photoId),
      ctx.appRoleOpt,
    );
    // WHY: Files go only after the row delete commits, so a rollback never leaves a row without a file.
    await Promise.all(keys.map((key) => storage.delete(key)));
    return { deleted: true };
  });
}
