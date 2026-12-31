import { z } from 'zod';
import { ValidationError } from '#generic/errors.js';
import type { ChannelId } from '#product/coreTypes.js';

export type Tier1ChannelId = 'ebay' | 'reverb' | 'discogs' | 'etsy';
export type ChannelEnvironment = 'production' | 'sandbox' | 'draft_only';
export type ChannelAuthMethod = 'pat' | 'oauth2_pkce' | 'assisted';

export const tier1AppConfigSchema: z.ZodType<Tier1AppConfigPayload> = z.object({
  clientId: z.string(),
  clientSecret: z.string().optional(),
  ruName: z.string().optional(),
  shopId: z.string().optional(),
  scopes: z.string().optional(),
  userAgent: z.string().optional(),
});

export interface Tier1AppConfigPayload {
  clientId: string;
  clientSecret?: string | undefined;
  ruName?: string | undefined;
  shopId?: string | undefined;
  scopes?: string | undefined;
  userAgent?: string | undefined;
}

export interface Tier1OAuthEndpointSpec {
  readonly authorizeUrl: Readonly<Partial<Record<ChannelEnvironment, string>>>;
  readonly tokenUrl: Readonly<Partial<Record<ChannelEnvironment, string>>>;
  readonly defaultScopes: string;
  readonly tokenAuthMethod: 'basic' | 'post' | 'none';
  readonly requiresClientSecret: boolean;
  readonly usesRuNameAsRedirect: boolean;
}

export const DEFAULT_DISCOGS_USER_AGENT =
  'ResalePlatform/1.1 (+https://github.com/preston-bernstein/resale-platform)';

const TIER1_AUTH_METHODS: Readonly<Record<Tier1ChannelId, 'pat' | 'oauth2_pkce'>> = {
  reverb: 'pat',
  discogs: 'pat',
  ebay: 'oauth2_pkce',
  etsy: 'oauth2_pkce',
};

export const TIER1_OAUTH_SPECS: Readonly<Record<'ebay' | 'etsy', Tier1OAuthEndpointSpec>> = {
  ebay: {
    authorizeUrl: {
      production: 'https://auth.ebay.com/oauth2/authorize',
      sandbox: 'https://auth.sandbox.ebay.com/oauth2/authorize',
    },
    tokenUrl: {
      production: 'https://api.ebay.com/identity/v1/oauth2/token',
      sandbox: 'https://api.sandbox.ebay.com/identity/v1/oauth2/token',
    },
    defaultScopes:
      'https://api.ebay.com/oauth/api_scope/sell.inventory https://api.ebay.com/oauth/api_scope/sell.fulfillment https://api.ebay.com/oauth/api_scope/sell.marketing',
    tokenAuthMethod: 'basic',
    requiresClientSecret: true,
    usesRuNameAsRedirect: true,
  },
  etsy: {
    authorizeUrl: {
      production: 'https://www.etsy.com/oauth/connect',
      draft_only: 'https://www.etsy.com/oauth/connect',
    },
    tokenUrl: {
      production: 'https://api.etsy.com/v3/public/oauth/token',
      draft_only: 'https://api.etsy.com/v3/public/oauth/token',
    },
    defaultScopes: 'listings_r listings_w transactions_r shops_r',
    tokenAuthMethod: 'none',
    requiresClientSecret: false,
    usesRuNameAsRedirect: false,
  },
};

export function isTier1Channel(channel: ChannelId): channel is Tier1ChannelId {
  return Object.hasOwn(TIER1_AUTH_METHODS, channel);
}

export function getChannelAuthMethod(channel: ChannelId): ChannelAuthMethod {
  return isTier1Channel(channel) ? TIER1_AUTH_METHODS[channel] : 'assisted';
}

export function assertOAuthChannel(channel: ChannelId): 'ebay' | 'etsy' {
  if (channel !== 'ebay' && channel !== 'etsy') {
    throw new ValidationError(`Channel ${channel} does not use BYO OAuth2 PKCE`);
  }
  return channel;
}

export function assertPatChannel(channel: ChannelId): 'reverb' | 'discogs' {
  if (channel !== 'reverb' && channel !== 'discogs') {
    throw new ValidationError(`Channel ${channel} does not accept Personal Access Tokens`);
  }
  return channel;
}

export function resolveOAuthEndpointUrl(
  map: Readonly<Partial<Record<ChannelEnvironment, string>>>,
  environment: ChannelEnvironment,
): string {
  return map[environment] ?? map.production ?? '';
}

function parseUrlQueryParams(rawUrl: string): URLSearchParams {
  try {
    return new URL(rawUrl).searchParams;
  } catch (err) {
    throw new ValidationError(
      'callbackUrl must be a valid URL containing code and state',
      undefined,
      undefined,
      err,
    );
  }
}

function assertNoOAuthErrorParam(params: URLSearchParams | null): void {
  const oauthError = params?.get('error');
  if (!oauthError) return;
  const desc = params?.get('error_description');
  const suffix = desc ? ` (${desc})` : '';
  throw new ValidationError(`Marketplace OAuth error: ${oauthError}${suffix}`);
}

export function parseOAuthCallbackInput(input: {
  code?: string | undefined;
  state?: string | undefined;
  callbackUrl?: string | undefined;
}): { code: string; state: string } {
  const params = input.callbackUrl ? parseUrlQueryParams(input.callbackUrl.trim()) : null;
  assertNoOAuthErrorParam(params);
  const code = (input.code ?? params?.get('code') ?? '').trim();
  const state = (input.state ?? params?.get('state') ?? '').trim();
  if (!code || !state) {
    throw new ValidationError('OAuth completion requires both code and state parameters');
  }
  return { code, state };
}
