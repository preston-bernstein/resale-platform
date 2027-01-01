import { z } from 'zod';
import { HTTP_STATUS } from '#generic/errors.js';
import { createJsonHttpClient, parseRetryAfterMs } from '#generic/http/httpClient.js';
import type { ChannelId } from '#product/coreTypes.js';
import { parseWireJson } from '../adapters/jsonReaders.js';
import {
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
} from '../core/errors.js';

// WHY: the sidecar caps one operation at about 40s, so the client waits longer than that.
const DEFAULT_SIDECAR_TIMEOUT_MS = 60_000;
const DEFAULT_CAPACITY_RETRY_MS = 30_000;

export interface SidecarClientConfig {
  channel: ChannelId;
  baseUrl: string;
  token?: string | undefined;
  timeoutMs?: number | undefined;
  fetchImpl?: typeof fetch | undefined;
}

export interface SidecarProfile {
  /** Browser profile directory on the sidecar host. Omit for a throwaway context. */
  userDataDir?: string;
  namespace: string;
}

export interface SidecarFile {
  name: string;
  mimeType: string;
  bytes: Buffer;
}

export interface SidecarClient {
  createContext: (profile: SidecarProfile) => Promise<string>;
  createPage: (contextId: string) => Promise<string>;
  navigate: (pageId: string, url: string) => Promise<{ status: number; url: string }>;
  content: (pageId: string) => Promise<string>;
  fill: (pageId: string, selector: string, value: string) => Promise<void>;
  click: (pageId: string, selector: string) => Promise<{ url: string }>;
  upload: (pageId: string, selector: string, files: readonly SidecarFile[]) => Promise<number>;
  closeContext: (contextId: string) => Promise<void>;
}

const SIDECAR_CODE_BY_STATUS: Readonly<Record<number, string>> = {
  [HTTP_STATUS.NOT_FOUND]: 'SIDECAR_NOT_FOUND',
  [HTTP_STATUS.GATEWAY_TIMEOUT]: 'SIDECAR_TIMEOUT',
  [HTTP_STATUS.UNPROCESSABLE_ENTITY]: 'SIDECAR_REJECTED',
};

interface Transport {
  call: (method: string, path: string, body?: unknown) => Promise<Response>;
  json: <T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown) => Promise<T>;
}

type ContextApi = Pick<SidecarClient, 'createContext' | 'createPage' | 'closeContext'>;
type PageApi = Omit<SidecarClient, keyof ContextApi>;

const contextSchema = z.object({ context_id: z.string().min(1) });
const pageSchema = z.object({ page_id: z.string().min(1) });
const navigatedSchema = z.object({ status: z.number(), url: z.string() });
const contentSchema = z.object({ content: z.string() });
const clickedSchema = z.object({ url: z.string() });
const uploadedSchema = z.object({ uploaded: z.number() });

const contextPath = (contextId: string) => `/v1/contexts/${encodeURIComponent(contextId)}`;
const pagePath = (pageId: string, action: string) =>
  `/v1/pages/${encodeURIComponent(pageId)}/${action}`;

export function createSidecarClient(config: SidecarClientConfig): SidecarClient {
  const transport = createTransport(config);
  return { ...contextApi(transport), ...pageApi(transport) };
}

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

function createTransport(config: SidecarClientConfig): Transport {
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

function contextApi({ call, json }: Transport): ContextApi {
  return {
    async createContext(profile) {
      const body = {
        ...(profile.userDataDir ? { user_data_dir: profile.userDataDir } : {}),
        namespace: profile.namespace,
      };
      return (await json('POST', '/v1/contexts', contextSchema, body)).context_id;
    },
    async createPage(contextId) {
      const created = await json('POST', `${contextPath(contextId)}/pages`, pageSchema);
      return created.page_id;
    },
    async closeContext(contextId) {
      await call('DELETE', contextPath(contextId));
    },
  };
}

function toWireFile(file: SidecarFile) {
  return {
    name: file.name,
    mime_type: file.mimeType,
    content_base64: file.bytes.toString('base64'),
  };
}

function pageApi({ call, json }: Transport): PageApi {
  return {
    navigate: (pageId, url) => json('POST', pagePath(pageId, 'navigate'), navigatedSchema, { url }),
    async content(pageId) {
      return (await json('GET', pagePath(pageId, 'content'), contentSchema)).content;
    },
    async fill(pageId, selector, value) {
      await call('POST', pagePath(pageId, 'fill'), { selector, value });
    },
    click: (pageId, selector) =>
      json('POST', pagePath(pageId, 'click'), clickedSchema, { selector }),
    async upload(pageId, selector, files) {
      const body = { selector, files: files.map(toWireFile) };
      return (await json('POST', pagePath(pageId, 'upload'), uploadedSchema, body)).uploaded;
    },
  };
}
