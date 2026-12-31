import {
  type ChannelEnvironment,
  DEFAULT_DISCOGS_USER_AGENT,
  type Tier1AppConfigPayload,
  type Tier1ChannelId,
} from './tier1AuthConfig.js';

export interface ProbeSpec {
  url: string;
  headers: Record<string, string>;
  parseLabel: (body: Record<string, unknown>) => string | null;
}

export interface ProbeOutcome {
  ok: boolean;
  httpStatus: number | null;
  label: string | null;
  latencyMs: number;
  error: string | null;
}

const PROBE_TIMEOUT_MS = 10_000;

export async function runHttpProbe(
  probe: ProbeSpec,
  fetchImpl?: typeof fetch,
): Promise<ProbeOutcome> {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  const startedAt = Date.now();
  try {
    const res = await fetchFn(probe.url, {
      method: 'GET',
      headers: probe.headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - startedAt;
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      ok: res.ok,
      httpStatus: res.status,
      label: res.ok ? probe.parseLabel(body) : null,
      latencyMs,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: null,
      label: null,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function asNonEmptyStr(val: unknown): string | null {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function buildReverbProbe(environment: ChannelEnvironment, token: string): ProbeSpec {
  const host = environment === 'sandbox' ? 'sandbox.reverb.com' : 'api.reverb.com';
  return {
    url: `https://${host}/api/my/account`,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/hal+json',
      'Accept-Version': '3.0',
    },
    parseLabel: (b) =>
      asNonEmptyStr(b['shop_name']) ?? asNonEmptyStr(b['email']) ?? asNonEmptyStr(b['user_id']),
  };
}

function buildDiscogsProbe(token: string, userAgent?: string): ProbeSpec {
  return {
    url: 'https://api.discogs.com/oauth/identity',
    headers: {
      Authorization: `Discogs token=${token}`,
      'User-Agent': userAgent ?? DEFAULT_DISCOGS_USER_AGENT,
      Accept: 'application/json',
    },
    parseLabel: (b) => asNonEmptyStr(b['username']),
  };
}

function buildEtsyProbe(token: string, appConfig: Tier1AppConfigPayload | null): ProbeSpec {
  return {
    url: 'https://openapi.etsy.com/v3/application/users/me',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-api-key': appConfig?.clientId ?? '',
      Accept: 'application/json',
    },
    parseLabel: (b) => {
      const shop = asNonEmptyStr(b['shop_id']) ?? appConfig?.shopId ?? null;
      return shop ? `shop:${shop}` : asNonEmptyStr(b['user_id']);
    },
  };
}

function buildEbayProbe(environment: ChannelEnvironment, token: string): ProbeSpec {
  const host = environment === 'sandbox' ? 'api.sandbox.ebay.com' : 'api.ebay.com';
  return {
    url: `https://${host}/sell/inventory/v1/inventory_item?limit=1`,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    parseLabel: () => (environment === 'sandbox' ? 'eBay Sandbox' : 'eBay Seller'),
  };
}

export function buildTier1ProbeSpec(params: {
  channel: Tier1ChannelId;
  environment: ChannelEnvironment;
  token: string;
  appConfig: Tier1AppConfigPayload | null;
  userAgent?: string | undefined;
}): ProbeSpec {
  switch (params.channel) {
    case 'reverb':
      return buildReverbProbe(params.environment, params.token);
    case 'discogs':
      return buildDiscogsProbe(params.token, params.userAgent);
    case 'etsy':
      return buildEtsyProbe(params.token, params.appConfig);
    case 'ebay':
      return buildEbayProbe(params.environment, params.token);
  }
}
