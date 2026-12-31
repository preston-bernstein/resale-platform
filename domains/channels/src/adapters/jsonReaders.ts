import type { z } from 'zod';
import { HTTP_STATUS } from '#generic/errors.js';
import type { ChannelId } from '#product/coreTypes.js';
import { ConnectorPlatformError } from '../core/errors.js';

/** Reads a provider reply as JSON of the expected shape. Errors name fields, never values. */
export async function parseWireJson<T>(
  channel: ChannelId,
  res: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await res.json();
  } catch (err) {
    throw new ConnectorPlatformError(
      channel,
      'INVALID_JSON',
      err instanceof Error ? err.message : 'Malformed JSON response',
      err,
    );
  }
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const fields = parsed.error.issues.map((issue) => issue.path.join('.') || '(body)').join(', ');
  throw new ConnectorPlatformError(channel, 'INVALID_RESPONSE', `Unexpected fields: ${fields}`);
}

export const buildJsonInit = (method: string, body?: unknown, allowNotFound = false) => ({
  method,
  allowNotFound,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

type Requester = (
  credential: string,
  path: string,
  init: RequestInit & { allowNotFound?: boolean },
) => Promise<Response>;

export interface JsonReaders {
  json<T>(
    credential: string,
    path: string,
    schema: z.ZodType<T>,
    send: { method: string; body?: unknown },
  ): Promise<T>;
  jsonOrNull<T>(credential: string, path: string, schema: z.ZodType<T>): Promise<T | null>;
}

/** The two schema-checked JSON calls of a channel client. `jsonOrNull` reads a 404 as `null`. */
export function buildJsonReaders(channel: ChannelId, request: Requester): JsonReaders {
  return {
    async json(credential, path, schema, send) {
      const res = await request(credential, path, buildJsonInit(send.method, send.body));
      return parseWireJson(channel, res, schema);
    },
    async jsonOrNull(credential, path, schema) {
      const res = await request(credential, path, { method: 'GET', allowNotFound: true });
      return res.status === HTTP_STATUS.NOT_FOUND ? null : parseWireJson(channel, res, schema);
    },
  };
}
