import ky, { HTTPError } from 'ky';
import { HTTP_STATUS } from './http/http.js';

export { checkNtfyHealth } from './ntfyHealth.js';

const NTFY_HTTP_TIMEOUT_MS = 10_000;
const NTFY_RETRY_LIMIT = 2;
const NTFY_TOO_MANY_REQUESTS = 429;
const NTFY_RETRY_STATUS_CODES = [
  HTTP_STATUS.REQUEST_TIMEOUT,
  NTFY_TOO_MANY_REQUESTS,
  HTTP_STATUS.INTERNAL_SERVER_ERROR,
  HTTP_STATUS.BAD_GATEWAY,
  HTTP_STATUS.SERVICE_UNAVAILABLE,
  HTTP_STATUS.GATEWAY_TIMEOUT,
];

export type NtfyPriority = 'min' | 'low' | 'default' | 'high' | 'urgent';

const PRIORITY_MIN = 1;
const PRIORITY_LOW = 2;
const PRIORITY_DEFAULT = 3;
const PRIORITY_HIGH = 4;
const PRIORITY_URGENT = 5;

const NTFY_PRIORITY_NUM: Readonly<Record<NtfyPriority, number>> = {
  min: PRIORITY_MIN,
  low: PRIORITY_LOW,
  default: PRIORITY_DEFAULT,
  high: PRIORITY_HIGH,
  urgent: PRIORITY_URGENT,
};

export interface NtfyAction {
  action: 'view' | 'http';
  label: string;
  url: string;
  method?: 'POST' | 'GET';
  headers?: Record<string, string>;
  body?: string;
  clear?: boolean;
}

export interface NtfyMessage {
  title: string;
  body: string;
  priority?: NtfyPriority;
  tags?: string[];
  clickUrl?: string | undefined;
  actions?: NtfyAction[] | undefined;
}

export interface AlertSink {
  send(message: NtfyMessage): Promise<void>;
}

/**
 * Publishes alerts via ntfy's JSON API (`POST <baseUrl>`) so Unicode characters,
 * em-dashes, newlines, or commas/semicolons in item titles and action URLs never
 * break HTTP header encoding or allow Actions header delimiter injection.
 */
export class NtfyClient implements AlertSink {
  constructor(
    private readonly baseUrl: string,
    private readonly topic: string,
    private readonly token?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: NtfyMessage): Promise<void> {
    if (!this.topic.trim()) {
      throw new Error('ntfy topic must be non-empty');
    }
    const url = this.baseUrl.replace(/\/+$/, '');
    const headers: Record<string, string> = this.token
      ? { Authorization: `Bearer ${this.token}` }
      : {};
    try {
      await ky.post(url, {
        headers,
        json: buildNtfyPayload(this.topic, message),
        timeout: NTFY_HTTP_TIMEOUT_MS,
        retry: {
          limit: NTFY_RETRY_LIMIT,
          methods: ['post'],
          statusCodes: NTFY_RETRY_STATUS_CODES,
        },
        throwHttpErrors: true,
        fetch: this.fetchImpl,
      });
    } catch (err) {
      if (err instanceof HTTPError) {
        throw new Error(`ntfy publish failed with status ${err.response.status}`, { cause: err });
      }
      throw err;
    }
  }
}

export class InMemoryAlertSink implements AlertSink {
  readonly messages: NtfyMessage[] = [];
  send(message: NtfyMessage): Promise<void> {
    this.messages.push(message);

    return Promise.resolve();
  }
}

/**
 * Best-effort alert dispatcher that never throws (ensuring transient alert/ntfy
 * outages never roll back an ACID DB lock or crash an offer/refresh workflow).
 */
export async function trySendAlert(
  alertSink: AlertSink | undefined,
  message: NtfyMessage,
): Promise<string | undefined> {
  if (!alertSink) return undefined;
  try {
    await alertSink.send(message);
    return undefined;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

function serializeAction(a: NtfyAction): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    action: a.action,
    label: a.label,
    url: a.url,
  };
  if (a.action === 'http') {
    entry['method'] = a.method ?? 'POST';
    if (a.headers && Object.keys(a.headers).length > 0) entry['headers'] = a.headers;
    if (a.body !== undefined) entry['body'] = a.body;
  }
  if (a.clear !== undefined) entry['clear'] = a.clear;
  return entry;
}

function buildNtfyPayload(topic: string, message: NtfyMessage): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    topic,
    title: message.title,
    message: message.body,
    priority: NTFY_PRIORITY_NUM[message.priority ?? 'default'],
  };
  if (message.tags && message.tags.length > 0) payload['tags'] = message.tags;
  if (message.clickUrl) payload['click'] = message.clickUrl;
  if (message.actions && message.actions.length > 0) {
    payload['actions'] = message.actions.map(serializeAction);
  }
  return payload;
}
