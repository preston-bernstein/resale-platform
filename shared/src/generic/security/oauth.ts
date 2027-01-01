import * as oauth from 'oauth4webapi';
import { z } from 'zod';

const DEFAULT_TOKEN_TTL_SECONDS = 3600;
const DEFAULT_OAUTH_TIMEOUT_MS = 15_000;

export type RefreshTokenFn = (refreshToken: string) => Promise<{
  accessToken: string;
  refreshToken?: string | undefined;
  expiresInSeconds: number;
}>;

// WHY: a token endpoint may answer `null` or a list; both must read as a reply with no fields.
const jsonObject = z.record(z.string(), z.unknown()).catch({});

/**
 * Product-agnostic RFC 6749 OAuth 2.0 refresh-token grant helper backed by `oauth4webapi` (MIT).
 */
export function createOAuth2RefreshFn(config: {
  issuer: string;
  tokenEndpoint: string;
  clientId: string;
  clientSecret?: string | undefined;
  authMethod?: 'basic' | 'post' | 'none';
  timeoutMs?: number;
  fetchImpl?: typeof fetch | undefined;
}): RefreshTokenFn {
  const as: oauth.AuthorizationServer = {
    issuer: config.issuer,
    token_endpoint: config.tokenEndpoint,
  };
  const client: oauth.Client = { client_id: config.clientId };
  const clientAuth = buildClientAuth(config.authMethod, config.clientSecret);
  const timeoutMs = config.timeoutMs ?? DEFAULT_OAUTH_TIMEOUT_MS;

  return async (refreshToken: string) => {
    const response = await oauth.refreshTokenGrantRequest(as, client, clientAuth, refreshToken, {
      signal: () => AbortSignal.timeout(timeoutMs),
      ...(config.fetchImpl ? { [oauth.customFetch]: config.fetchImpl } : {}),
    });
    const result = await oauth.processRefreshTokenResponse(as, client, response);
    const rawExpires = result.expires_in;
    const expiresInSeconds =
      typeof rawExpires === 'number' && Number.isFinite(rawExpires) && rawExpires > 0
        ? Math.floor(rawExpires)
        : DEFAULT_TOKEN_TTL_SECONDS;
    return {
      accessToken: result.access_token,
      refreshToken: result.refresh_token,
      expiresInSeconds,
    };
  };
}

export interface OAuth2CodeExchangeConfig {
  tokenEndpoint: string;
  clientId: string;
  clientSecret?: string | undefined;
  authMethod?: 'basic' | 'post' | 'none';
  code: string;
  redirectUri: string;
  codeVerifier: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch | undefined;
}

export interface OAuth2TokenResponse {
  accessToken: string;
  refreshToken?: string | undefined;
  expiresInSeconds: number;
  scope?: string | undefined;
}

function buildExchangeHeaders(config: OAuth2CodeExchangeConfig): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  if (config.authMethod === 'basic' && config.clientSecret) {
    const encoded = Buffer.from(`${config.clientId}:${config.clientSecret}`, 'utf8').toString(
      'base64',
    );
    headers['Authorization'] = `Basic ${encoded}`;
  }
  return headers;
}

function buildExchangeBody(config: OAuth2CodeExchangeConfig): URLSearchParams {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: config.code,
    redirect_uri: config.redirectUri,
    code_verifier: config.codeVerifier,
  });
  if (config.authMethod !== 'basic') form.set('client_id', config.clientId);
  if (config.authMethod === 'post' && config.clientSecret) {
    form.set('client_secret', config.clientSecret);
  }
  return form;
}

function extractOAuthErrorDetail(body: Record<string, unknown>, status: number): string {
  if (typeof body['error_description'] === 'string') return body['error_description'];
  if (typeof body['error'] === 'string') return body['error'];
  return `HTTP ${status}`;
}

/**
 * Product-agnostic RFC 6749 OAuth 2.0 authorization-code + PKCE token exchange.
 * Accepts non-URI `redirect_uri` values (such as eBay RuName strings).
 */
export async function exchangeOAuth2AuthorizationCode(
  config: OAuth2CodeExchangeConfig,
): Promise<OAuth2TokenResponse> {
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_OAUTH_TIMEOUT_MS;
  const response = await fetchFn(config.tokenEndpoint, {
    method: 'POST',
    headers: buildExchangeHeaders(config),
    body: buildExchangeBody(config).toString(),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = jsonObject.parse(await response.json().catch(() => ({})));
  if (!response.ok || typeof body['access_token'] !== 'string') {
    throw new Error(
      `OAuth token exchange failed: ${extractOAuthErrorDetail(body, response.status)}`,
    );
  }
  const rawExpires = body['expires_in'];
  const expiresInSeconds =
    typeof rawExpires === 'number' && Number.isFinite(rawExpires) && rawExpires > 0
      ? Math.floor(rawExpires)
      : DEFAULT_TOKEN_TTL_SECONDS;
  return {
    accessToken: body['access_token'],
    refreshToken: typeof body['refresh_token'] === 'string' ? body['refresh_token'] : undefined,
    expiresInSeconds,
    scope: typeof body['scope'] === 'string' ? body['scope'] : undefined,
  };
}

function buildClientAuth(
  authMethod: 'basic' | 'post' | 'none' | undefined,
  clientSecret: string | undefined,
): oauth.ClientAuth {
  if (authMethod === 'none' || !clientSecret) return oauth.None();
  if (authMethod === 'post') return oauth.ClientSecretPost(clientSecret);
  return oauth.ClientSecretBasic(clientSecret);
}
