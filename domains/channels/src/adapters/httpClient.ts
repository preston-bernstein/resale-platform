import { HTTP_STATUS, ValidationError } from '#generic/errors.js';
import { createJsonHttpClient, parseRetryAfterMs } from '#generic/httpClient.js';
import type { ChannelId } from '#product/coreTypes.js';
import { ConnectorPlatformError, ConnectorRateLimitedError } from '../core/errors.js';
import { checkProviderRateLimitHeaders } from '../core/rateLimits.js';
import type { AdapterRemoteState, ListingMutationResult } from '../types.js';

const DEFAULT_429_RETRY_AFTER_MS = 60_000;
const ISO_DATE_LEN = 10;

export function assertValidSinceDate(since: Date): void {
  if (Number.isNaN(since.getTime())) {
    throw new ValidationError('since must be a valid Date');
  }
}

export function parseValidDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms) : null;
}

export function toIsoDateOnly(raw: string | undefined): string {
  const valid = parseValidDate(raw);
  return (valid ?? new Date()).toISOString().slice(0, ISO_DATE_LEN);
}

export const NOT_FOUND_REMOTE_STATE: Readonly<AdapterRemoteState> = Object.freeze({
  exists: false,
  status: 'ended',
  priceCents: null,
});

export interface ChannelHttpClientOptions {
  channel: ChannelId;
  baseUrl: string;
  buildAuthHeaders: (credential: string) => Record<string, string>;
  defaultHeaders?: Record<string, string>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch | undefined;
}

export interface ChannelHttpClient {
  request(
    credential: string,
    path: string,
    init?: RequestInit & { allowNotFound?: boolean },
  ): Promise<Response>;
  send(credential: string, method: string, path: string, body?: unknown): Promise<Response>;
  json<T>(credential: string, method: string, path: string, body?: unknown): Promise<T>;
  jsonOrNull<T>(credential: string, path: string, init?: RequestInit): Promise<T | null>;
  mutate(
    credential: string,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ListingMutationResult>;
}

async function assertChannelResponse(
  channel: ChannelId,
  res: Response,
  allowNotFound: boolean,
): Promise<Response> {
  if (res.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    throw new ConnectorRateLimitedError(
      channel,
      parseRetryAfterMs(res.headers) ?? DEFAULT_429_RETRY_AFTER_MS,
    );
  }
  if (!res.ok) {
    checkProviderRateLimitHeaders(channel, res.headers, Date.now());
    if (!(allowNotFound && res.status === HTTP_STATUS.NOT_FOUND)) {
      throw new ConnectorPlatformError(channel, String(res.status), await res.text());
    }
  }
  return res;
}

const buildJsonInit = (method: string, body?: unknown, allowNotFound = false) => ({
  method,
  allowNotFound,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

function buildChannelRequester(options: ChannelHttpClientOptions) {
  const http = createJsonHttpClient({
    baseUrl: options.baseUrl,
    defaultHeaders: { 'Content-Type': 'application/json', ...options.defaultHeaders },
    timeoutMs: options.timeoutMs,
    fetchImpl: options.fetchImpl,
  });
  return async (
    credential: string,
    path: string,
    init: RequestInit & { allowNotFound?: boolean } = {},
  ): Promise<Response> => {
    const { allowNotFound = false, ...fetchInit } = init;
    const res = await http(path, {
      ...fetchInit,
      headers: {
        ...options.buildAuthHeaders(credential),
        ...(fetchInit.headers as Record<string, string> | undefined),
      },
    });
    return assertChannelResponse(options.channel, res, allowNotFound);
  };
}

async function parseChannelJson<T>(channel: ChannelId, res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new ConnectorPlatformError(
      channel,
      'INVALID_JSON',
      err instanceof Error ? err.message : 'Malformed JSON response',
      err,
    );
  }
}

/**
 * Marketplace-aware wrapper over generic `createJsonHttpClient` adding per-call auth headers,
 * HTTP 429 & rate-limit header handling, opt-in 404 passthrough (`jsonOrNull`/`mutate` only),
 * and secret-scrubbed `ConnectorPlatformError`.
 */
export function createChannelHttpClient(options: ChannelHttpClientOptions): ChannelHttpClient {
  const request = buildChannelRequester(options);
  return {
    request,
    send: (credential, method, path, body) =>
      request(credential, path, buildJsonInit(method, body, false)),
    async json<T>(credential: string, method: string, path: string, body?: unknown): Promise<T> {
      const res = await request(credential, path, buildJsonInit(method, body, false));
      return parseChannelJson<T>(options.channel, res);
    },
    async jsonOrNull<T>(
      credential: string,
      path: string,
      init: RequestInit = { method: 'GET' },
    ): Promise<T | null> {
      const res = await request(credential, path, { ...init, allowNotFound: true });
      return res.status === HTTP_STATUS.NOT_FOUND
        ? null
        : parseChannelJson<T>(options.channel, res);
    },
    async mutate(
      credential: string,
      method: string,
      path: string,
      body?: unknown,
    ): Promise<ListingMutationResult> {
      const res = await request(credential, path, buildJsonInit(method, body, true));
      return res.status === HTTP_STATUS.NOT_FOUND
        ? { ok: false, reason: 'not_found' }
        : { ok: true };
    },
  };
}
