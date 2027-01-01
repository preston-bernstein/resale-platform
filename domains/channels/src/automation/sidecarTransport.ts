import type { z } from 'zod';
import { HTTP_STATUS } from '#generic/errors.js';
import { createJsonHttpClient, parseRetryAfterMs } from '#generic/http/httpClient.js';
import type { ChannelId } from '#product/coreTypes.js';
import { parseWireJson } from '../adapters/jsonReaders.js';
import {
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
} from '../core/errors.js';
import type { SidecarClientConfig, SidecarTransport } from './sidecarContract.js';

// WHY: the sidecar caps one operation at about 40s, so the client waits longer than that.
const DEFAULT_SIDECAR_TIMEOUT_MS = 60_000;
const DEFAULT_CAPACITY_RETRY_MS = 30_000;

const SIDECAR_CODE_BY_STATUS: Readonly<Record<number, string>> = {
  [HTTP_STATUS.NOT_FOUND]: 'SIDECAR_NOT_FOUND',
  [HTTP_STATUS.GATEWAY_TIMEOUT]: 'SIDECAR_TIMEOUT',
  [HTTP_STATUS.UNPROCESSABLE_ENTITY]: 'SIDECAR_REJECTED',
};

/** Maps a failed sidecar response to the adapter error types. The body is never copied out. */
function sidecarFailure(channel: ChannelId, res: Response): Error {
  if (res.status === HTTP_STATUS.UNAUTHORIZED) {
    return new ConnectorNotConfiguredError(channel, 'STEALTH_SIDECAR_TOKEN');
  }
  if (res.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    const wait = parseRetryAfterMs(res.headers) ?? DEFAULT_CAPACITY_RETRY_MS;
    return new ConnectorRateLimitedError(channel, wait);
  }
  const code = SIDECAR_CODE_BY_STATUS[res.status] ?? 'SIDECAR_ERROR';
  return new ConnectorPlatformError(channel, code, `sidecar answered HTTP ${res.status}`);
}

export function createTransport(config: SidecarClientConfig): SidecarTransport {
  const http = createJsonHttpClient({
    baseUrl: config.baseUrl,
    timeoutMs: config.timeoutMs ?? DEFAULT_SIDECAR_TIMEOUT_MS,
    fetchImpl: config.fetchImpl,
    defaultHeaders: {
      'Content-Type': 'application/json',
      ...(config.token ? { Authorization: `Bearer ${config.token}` } : {}),
    },
  });
  async function call(method: string, path: string, body?: unknown): Promise<Response> {
    let res: Response;
    try {
      res = await http(path, {
        method,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (err) {
      const kind = err instanceof Error ? err.name : 'error';
      throw new ConnectorPlatformError(
        config.channel,
        'SIDECAR_UNAVAILABLE',
        `request failed (${kind})`,
        err,
      );
    }
    if (!res.ok) throw sidecarFailure(config.channel, res);
    return res;
  }
  return {
    call,
    json: async <T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown) =>
      parseWireJson(config.channel, await call(method, path, body), schema),
  };
}
