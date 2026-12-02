import type { KeyRing } from '#generic/crypto.js';
import type { DbPool } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { ChannelEnvironment, Tier1AppConfigPayload } from '../core/tier1AuthConfig.js';

export interface ConnectChannelPatParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  token: string;
  environment?: ChannelEnvironment;
  userAgent?: string;
}

export interface ConnectChannelPatResult {
  connectionId: string;
  channel: ChannelId;
  environment: ChannelEnvironment;
  authScheme: 'pat';
  status: 'active';
}

export interface SaveAppCredentialsParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  environment?: ChannelEnvironment;
  config: Tier1AppConfigPayload;
}

export interface SaveAppCredentialsResult {
  channel: ChannelId;
  environment: ChannelEnvironment;
  configured: true;
  hasClientSecret: boolean;
  ruName: string | null;
  shopId: string | null;
}

export interface StartPersistedOAuthParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  callbackUrl: string;
  environment?: ChannelEnvironment;
  clientId?: string;
}

export interface StartPersistedOAuthResult {
  channel: ChannelId;
  environment: ChannelEnvironment;
  authorizeUrl: string;
  state: string;
  codeChallenge: string;
  expiresAt: string;
}

export interface CompleteChannelOAuthParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  code?: string;
  state?: string;
  callbackUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface CompleteChannelOAuthResult {
  connectionId: string;
  channel: ChannelId;
  environment: ChannelEnvironment;
  status: 'active';
  expiresAt: string;
}

export interface TestChannelConnectionParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  environment?: ChannelEnvironment;
  fetchImpl?: typeof fetch;
}

export interface ChannelConnectionTestResult {
  ok: boolean;
  channel: ChannelId;
  environment: ChannelEnvironment;
  httpStatus: number | null;
  accountLabel: string | null;
  error: string | null;
  latencyMs: number;
}
