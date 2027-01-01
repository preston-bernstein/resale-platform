import { type DbClient, type DbPool, withTenantTx } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import { type createServiceApp, HTTP_STATUS } from '#generic/http/http.js';
import type { AlertSink } from '#generic/ntfy.js';
import { type VerifiedActionToken, verifyActionToken } from '#generic/security/actionToken.js';
import { completeAndReconcileManualTask } from '#listings';
import { releaseLocalPickupReservation } from '#negotiation';
import {
  type ActionTokenKind,
  buildAppDeepLink,
  consumeActionToken,
  isActionTokenKind,
} from '#product/actionTokens.js';
import { scrubSecrets } from '#product/scrub.js';
import { NOTIFICATION_TEST_ROUTE_SCHEMA, SIGNED_ACTION_ROUTE_SCHEMA } from './operatorSchemas.js';

export interface ActionRoutesContext {
  pool: DbPool;
  appRoleOpt?: { role: string } | undefined;
  actionTokenSecret?: Buffer | undefined;
  alertSink?: AlertSink | undefined;
  ntfyTopic?: string | undefined;
  appPublicUrl?: string | undefined;
}

export function registerSignedActionRoute(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  ctx: ActionRoutesContext,
): void {
  app.post('/api/actions', { schema: SIGNED_ACTION_ROUTE_SCHEMA }, async (req, reply) => {
    if (!ctx.actionTokenSecret) {
      return reply.serviceUnavailable('Signed quick-actions are not configured on this worker');
    }
    const claims = verifyActionToken(ctx.actionTokenSecret, req.body.token);
    if (!claims) return reply.unauthorized('Invalid or expired action token');
    if (!isActionTokenKind(claims.act)) return reply.badRequest('Unsupported action kind');

    const result = await consumeAndExecuteInTx(ctx, claims, claims.act);
    req.log.info(
      {
        event: 'operator.action.executed',
        tenant_id: claims.tid,
        action: claims.act,
        resource_id: claims.rid,
        jti: claims.jti,
      },
      'signed ntfy quick-action executed',
    );
    return reply.code(HTTP_STATUS.OK).send({
      action: claims.act,
      resourceId: claims.rid,
      status: 'executed',
      result,
    });
  });
}

export function registerNotificationTestRoute(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  ctx: ActionRoutesContext,
): void {
  app.post(
    '/api/notifications/test',
    { schema: NOTIFICATION_TEST_ROUTE_SCHEMA },
    async (_req, reply) => {
      if (!ctx.alertSink) {
        return reply.serviceUnavailable('Alert sink is not configured on this worker');
      }
      const clickUrl = buildAppDeepLink(ctx.appPublicUrl, '/');
      try {
        await ctx.alertSink.send({
          title: 'Resale Platform — Test Notification',
          body: 'External ntfy delivery is wired and working cleanly.',
          priority: 'default',
          tags: ['white_check_mark'],
          ...(clickUrl
            ? { clickUrl, actions: [{ action: 'view', label: 'Open App', url: clickUrl }] }
            : {}),
        });
      } catch (err) {
        const safeMsg = scrubSecrets(err instanceof Error ? err.message : String(err));
        return reply.badGateway(`ntfy delivery failed: ${safeMsg}`);
      }
      return reply.code(HTTP_STATUS.OK).send({
        sent: true,
        topic: ctx.ntfyTopic ?? 'resale-alerts',
      });
    },
  );
}

function executeActionInTx(
  tx: DbClient,
  action: ActionTokenKind,
  resourceId: string,
): Promise<unknown> {
  if (action === 'reservation.release') {
    return releaseLocalPickupReservation(tx, resourceId, 'released');
  }
  return completeAndReconcileManualTask(tx, resourceId);
}

function consumeAndExecuteInTx(
  ctx: ActionRoutesContext,
  claims: VerifiedActionToken,
  actionKind: ActionTokenKind,
): Promise<unknown> {
  return withTenantTx(
    ctx.pool,
    claims.tid,
    async (tx) => {
      const fresh = await consumeActionToken(tx, claims);
      if (!fresh) {
        throw new ConflictError('Action token has already been used', 'TOKEN_REPLAYED');
      }
      return executeActionInTx(tx, actionKind, claims.rid);
    },
    ctx.appRoleOpt,
  );
}
