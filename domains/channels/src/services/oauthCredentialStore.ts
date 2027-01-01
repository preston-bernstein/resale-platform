import { differenceInSeconds } from 'date-fns';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { unwrap, ValidationError } from '#generic/errors.js';
import type { AlertSink } from '#generic/ntfy.js';
import { isNullish } from '#generic/nullish.js';
import { encryptEnvelope, type KeyRing, rewrapEnvelopeDek } from '#generic/security/crypto.js';
import { createOAuth2RefreshFn, type RefreshTokenFn } from '#generic/security/oauth.js';
import { Singleflight } from '#generic/singleflight.js';
import type { ChannelId } from '#product/coreTypes.js';
import { buildAadScope } from '../core/rateLimits.js';
import {
  listStaleKeyVersionRows,
  updateWrappedDekRow,
  upsertEncryptedCredentials,
} from '../repo/credentialRepo.js';
import {
  APP_TX_OPTIONS,
  loadDecryptedCredentialRow,
  type OAuthTokenPayload,
  performCasTokenRefresh,
  toEnvelope,
} from './oauthRefresh.js';

export { createOAuth2RefreshFn, type OAuthTokenPayload, type RefreshTokenFn };

// WHY: Refresh at 80% of 1h OAuth access-token TTL (12 min ahead) to avoid mid-request expiry races.
const DEFAULT_REFRESH_AHEAD_SECONDS = 720;

/**
 * 4-Tier Multi-Tenant OAuth2 Token Manager (singleflight + 80% refresh-ahead + CAS + AEAD envelope).
 */
export class OAuthCredentialManager {
  private readonly singleflight = new Singleflight<string>();

  constructor(
    private readonly pool: DbPool,
    private readonly keyRing: KeyRing,
    private readonly alertSink?: AlertSink,
    private readonly channelUrlBuilder?: (channel: ChannelId) => string,
  ) {}

  async storeCredentials(params: {
    tenantId: string;
    connectionId: string;
    authScheme: 'oauth2' | 'oauth2_pkce' | 'oauth1a' | 'pat' | 'session_cookie';
    payload: OAuthTokenPayload;
    accessExpiresAt?: Date | null;
  }): Promise<void> {
    if (params.accessExpiresAt && Number.isNaN(params.accessExpiresAt.getTime())) {
      throw new ValidationError('accessExpiresAt must be a valid Date');
    }
    const envelope = encryptEnvelope(
      this.keyRing,
      unwrap(buildAadScope(params.tenantId, params.connectionId)),
      params.payload,
    );
    await withTenantTx(
      this.pool,
      params.tenantId,
      (tx) =>
        upsertEncryptedCredentials(tx, {
          connectionId: params.connectionId,
          authScheme: params.authScheme,
          envelope,
          accessExpiresAtIso: params.accessExpiresAt?.toISOString() ?? null,
        }),
      APP_TX_OPTIONS,
    );
  }

  async getValidAccessToken(params: {
    tenantId: string;
    connectionId: string;
    channel: ChannelId;
    refreshFn?: RefreshTokenFn | undefined;
    refreshAheadSeconds?: number;
  }): Promise<string> {
    const refreshAheadSec = resolveRefreshAheadSec(params.refreshAheadSeconds);
    const flightKey = unwrap(buildAadScope(params.tenantId, params.connectionId));
    return this.singleflight.run(flightKey, async () => {
      const loaded = await loadDecryptedCredentialRow(
        this.pool,
        this.keyRing,
        params.tenantId,
        params.connectionId,
      );
      const needsRefresh =
        !isNullish(loaded.accessExpiresAt) &&
        differenceInSeconds(loaded.accessExpiresAt, new Date()) <= refreshAheadSec;
      if (!needsRefresh || !params.refreshFn || !loaded.payload.refreshToken) {
        return loaded.payload.accessToken;
      }
      return performCasTokenRefresh({
        ...params,
        pool: this.pool,
        keyRing: this.keyRing,
        alertSink: this.alertSink,
        reconnectUrl: this.channelUrlBuilder?.(params.channel),
        expectedVersion: loaded.tokenVersion,
        refreshToken: loaded.payload.refreshToken,
        scopes: loaded.payload.scopes,
        refreshFn: params.refreshFn,
      });
    });
  }

  async rotateTenantDeks(tenantId: string): Promise<number> {
    return withTenantTx(
      this.pool,
      tenantId,
      async (tx) => {
        const rows = await listStaleKeyVersionRows(tx, this.keyRing.currentVersion);
        let rotated = 0;
        for (const r of rows) {
          const rw = rewrapEnvelopeDek(
            this.keyRing,
            unwrap(buildAadScope(tenantId, r.connection_id)),
            toEnvelope(r),
          );
          const updated = await updateWrappedDekRow(tx, {
            connectionId: r.connection_id,
            wrappedDek: rw.wrappedDek,
            newKeyVersion: rw.keyVersion,
            oldKeyVersion: r.key_version,
            tokenVersion: r.token_version,
          });
          if (updated) rotated++;
        }
        return rotated;
      },
      APP_TX_OPTIONS,
    );
  }
}

function resolveRefreshAheadSec(raw?: number): number {
  const value = raw ?? DEFAULT_REFRESH_AHEAD_SECONDS;
  if (!Number.isFinite(value) || value < 0) {
    throw new ValidationError(
      `refreshAheadSeconds must be a non-negative finite number, got ${value}`,
    );
  }
  return value;
}
