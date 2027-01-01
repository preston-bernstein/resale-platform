import type { DbClient } from '#generic/db.js';
import { isPgErrorCode, PG_ERROR_CODES } from '#generic/db.js';
import type { NtfyAction } from '#generic/ntfy.js';
import { signActionToken, type VerifiedActionToken } from '#generic/security/actionToken.js';

const MS_PER_SECOND = 1000;

export const ACTION_TOKEN_KINDS = ['reservation.release', 'manual_task.complete'] as const;
export type ActionTokenKind = (typeof ACTION_TOKEN_KINDS)[number];

const ACTION_KIND_SET: ReadonlySet<string> = new Set(ACTION_TOKEN_KINDS);

export function isActionTokenKind(value: string): value is ActionTokenKind {
  return ACTION_KIND_SET.has(value);
}

export interface AlertLinkConfig {
  appPublicUrl?: string | undefined;
  actionTokenSecret?: Buffer | undefined;
  actionTtlSeconds?: number;
}

export interface SignedActionPayload {
  url: string;
  token: string;
}

export interface AlertLinkBuilder {
  taskUrl?: (taskId: string) => string;
  conflictUrl?: (conflictId: string) => string;
  reservationUrl?: (reservationId: string) => string;
  offerUrl?: (threadId: string) => string;
  itemOffersUrl?: (itemId: string) => string;
  channelUrl?: (channel: string) => string;
  completeTaskAction?: (taskId: string, label: string) => NtfyAction;
  releaseReservationAction?: (reservationId: string, label: string) => NtfyAction;
}

function normalizeBaseUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  return trimmed ? trimmed.replace(/\/+$/, '') : undefined;
}

export function buildAppDeepLink(
  appPublicUrl: string | undefined,
  routePath: string,
): string | undefined {
  const base = normalizeBaseUrl(appPublicUrl);
  if (!base) return undefined;
  const suffix = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${base}${suffix}`;
}

export function buildSignedAction(
  config: AlertLinkConfig,
  params: { tenantId: string; action: ActionTokenKind; resourceId: string },
): SignedActionPayload | undefined {
  const base = normalizeBaseUrl(config.appPublicUrl);
  if (!base || !config.actionTokenSecret) return undefined;
  const token = signActionToken(config.actionTokenSecret, {
    tid: params.tenantId,
    act: params.action,
    rid: params.resourceId,
    ttlSeconds: config.actionTtlSeconds,
  });
  return { url: `${base}/api/actions`, token };
}

function toHttpActionButton(payload: SignedActionPayload, label: string): NtfyAction {
  return {
    action: 'http',
    label,
    url: payload.url,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: payload.token }),
    clear: true,
  };
}

function makeActionBuilder(
  config: AlertLinkConfig,
  tenantId: string,
  action: ActionTokenKind,
): (resourceId: string, label: string) => NtfyAction {
  return (resourceId, label) => {
    const signed = buildSignedAction(config, { tenantId, action, resourceId });
    if (!signed) throw new Error('Signed action config missing');
    return toHttpActionButton(signed, label);
  };
}

/**
 * Creates a tenant-scoped deep-link and signed quick-action button builder for ntfy alerts.
 * Signed tokens travel in the JSON POST body (never in URLs or proxy access logs).
 */
export function createTenantAlertLinks(
  config: AlertLinkConfig,
  tenantId: string,
): AlertLinkBuilder {
  const base = normalizeBaseUrl(config.appPublicUrl);
  if (!base) return {};
  const links: AlertLinkBuilder = {
    taskUrl: (id) => `${base}/tasks/${encodeURIComponent(id)}`,
    conflictUrl: (id) => `${base}/conflicts/${encodeURIComponent(id)}`,
    reservationUrl: (id) => `${base}/reservations/${encodeURIComponent(id)}`,
    offerUrl: (id) => `${base}/offers/${encodeURIComponent(id)}`,
    itemOffersUrl: (id) => `${base}/items/${encodeURIComponent(id)}?tab=offers`,
    channelUrl: (ch) => `${base}/channels/${encodeURIComponent(ch)}`,
  };
  if (config.actionTokenSecret) {
    links.completeTaskAction = makeActionBuilder(config, tenantId, 'manual_task.complete');
    links.releaseReservationAction = makeActionBuilder(config, tenantId, 'reservation.release');
  }
  return links;
}

/**
 * Atomically records a consumed action token JTI under tenant RLS.
 * Returns `false` if the token was already consumed (replay detected).
 */
export async function consumeActionToken(
  tx: DbClient,
  claims: VerifiedActionToken,
): Promise<boolean> {
  const expiresAtIso = new Date(claims.exp * MS_PER_SECOND).toISOString();
  try {
    await tx.query(
      `INSERT INTO core.consumed_action_tokens (jti, tenant_id, action_kind, resource_id, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [claims.jti, claims.tid, claims.act, claims.rid, expiresAtIso],
    );
    return true;
  } catch (err) {
    if (isPgErrorCode(err, PG_ERROR_CODES.UNIQUE_VIOLATION)) return false;
    throw err;
  }
}

/**
 * Prunes expired rows from `core.consumed_action_tokens` (executed under `resale_worker_dispatcher`).
 */
export async function pruneExpiredActionTokens(tx: DbClient): Promise<number> {
  const res = await tx.query(`DELETE FROM core.consumed_action_tokens WHERE expires_at < now()`);
  return res.rowCount ?? 0;
}
