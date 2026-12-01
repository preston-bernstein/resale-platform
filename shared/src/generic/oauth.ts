import * as oauth from 'oauth4webapi';

const DEFAULT_TOKEN_TTL_SECONDS = 3600;
const DEFAULT_OAUTH_TIMEOUT_MS = 15_000;

export type RefreshTokenFn = (refreshToken: string) => Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
}>;

function buildClientAuth(
  authMethod: 'basic' | 'post' | 'none' | undefined,
  clientSecret: string | undefined,
): oauth.ClientAuth {
  if (authMethod === 'none' || !clientSecret) return oauth.None();
  if (authMethod === 'post') return oauth.ClientSecretPost(clientSecret);
  return oauth.ClientSecretBasic(clientSecret);
}

/**
 * Product-agnostic RFC 6749 OAuth 2.0 refresh-token grant helper backed by `oauth4webapi` (MIT).
 */
export function createOAuth2RefreshFn(config: {
  issuer: string;
  tokenEndpoint: string;
  clientId: string;
  clientSecret?: string;
  authMethod?: 'basic' | 'post' | 'none';
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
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
