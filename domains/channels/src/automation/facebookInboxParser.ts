import type { FacebookInboxMessage } from './facebookInboxTypes.js';

interface WalkContext {
  threadId?: string | undefined;
  listingId?: string | undefined;
  threadUrl?: string | undefined;
  buyerHandle?: string | undefined;
}

type JsonRecord = Record<string, unknown>;
const MAX_BODY_CHARS = 4000;
const LISTING_URL_RE = /\/marketplace\/item\/([0-9]+)/;
const THREAD_URL_RE = /(?:https?:\/\/www\.facebook\.com)?(\/messages\/(?:t\/)?[A-Za-z0-9._-]+\/?)/;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function firstText(record: JsonRecord, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const found = text(record[key]);
    if (found !== undefined) return found;
  }
  return undefined;
}

function stringValues(record: JsonRecord): string[] {
  return Object.values(record).filter((v): v is string => typeof v === 'string');
}

function listingIdFrom(record: JsonRecord, fallback: string | undefined): string | undefined {
  const direct = firstText(record, [
    'marketplace_listing_id',
    'marketplaceListingId',
    'listing_id',
    'listingId',
  ]);
  if (direct) return direct;
  for (const value of stringValues(record)) {
    const match = LISTING_URL_RE.exec(value);
    if (match?.[1]) return match[1];
  }
  return fallback;
}

function threadUrlFrom(record: JsonRecord, fallback: string | undefined): string | undefined {
  for (const value of stringValues(record)) {
    const match = THREAD_URL_RE.exec(value);
    if (match?.[1]) return `https://www.facebook.com${match[1]}`;
  }
  return fallback;
}

function extendContext(record: JsonRecord, ctx: WalkContext): WalkContext {
  const threadId =
    firstText(record, ['thread_id', 'threadId', 'thread_key', 'threadKey']) ?? ctx.threadId;
  const listingId = listingIdFrom(record, ctx.listingId);
  const threadUrl = threadUrlFrom(record, ctx.threadUrl);
  const buyerHandle =
    firstText(record, [
      'buyer_name',
      'buyerName',
      'participant_name',
      'participantName',
      'other_participant_name',
      'otherParticipantName',
    ]) ?? ctx.buyerHandle;
  return { threadId, listingId, threadUrl, buyerHandle };
}

function boolFlag(record: JsonRecord, keys: readonly string[]): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') return value;
  }
  return undefined;
}

function directionOf(record: JsonRecord): 'inbound' | 'outbound' {
  const flag = boolFlag(record, [
    'is_sent_by_viewer',
    'isSentByViewer',
    'from_viewer',
    'fromViewer',
    'is_outbound',
    'isOutbound',
  ]);
  if (flag !== undefined) return flag ? 'outbound' : 'inbound';
  const raw = firstText(record, ['direction'])?.toLowerCase();
  return raw === 'outbound' || raw === 'sent' || raw === 'seller' ? 'outbound' : 'inbound';
}

function senderName(record: JsonRecord): string | undefined {
  const direct = firstText(record, ['sender_name', 'senderName', 'from_name', 'fromName']);
  if (direct) return direct;
  const sender = record['sender'];
  return isRecord(sender) ? firstText(sender, ['name', 'display_name', 'displayName']) : undefined;
}

function looksLikeMessage(record: JsonRecord): boolean {
  if (firstText(record, ['message_id', 'messageId'])) return true;
  const typename = firstText(record, ['__typename']);
  if (typename && /message/i.test(typename)) return true;
  return typeof record['body'] === 'string' && senderName(record) !== undefined;
}

function messageFrom(record: JsonRecord, ctx: WalkContext): FacebookInboxMessage | null {
  if (!looksLikeMessage(record)) return null;
  const externalMessageId = firstText(record, ['message_id', 'messageId', 'id']);
  const externalThreadId = firstText(record, ['thread_id', 'threadId']) ?? ctx.threadId;
  const rawBody = firstText(record, ['body', 'text', 'snippet', 'message', 'content']);
  if (!externalMessageId || !externalThreadId || !rawBody) return null;
  const body = rawBody.slice(0, MAX_BODY_CHARS);
  return {
    externalMessageId,
    externalThreadId,
    externalListingId: listingIdFrom(record, ctx.listingId) ?? null,
    buyerHandle: senderName(record) ?? ctx.buyerHandle ?? 'Facebook buyer',
    body,
    direction: directionOf(record),
    threadUrl: threadUrlFrom(record, ctx.threadUrl) ?? null,
  };
}

function walk(node: unknown, ctx: WalkContext, out: Map<string, FacebookInboxMessage>): void {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, ctx, out);
    return;
  }
  if (!isRecord(node)) return;
  const next = extendContext(node, ctx);
  const message = messageFrom(node, next);
  if (message) out.set(`${message.externalThreadId}:${message.externalMessageId}`, message);
  for (const value of Object.values(node)) walk(value, next, out);
}
function parsePayload(body: string): unknown {
  const trimmed = body.replace(/^for\s*\(;;\);/, '').trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

/** Parse captured Facebook GraphQL/JSON responses into normalized inbox messages. */
export function parseFacebookInboxResponses(
  responses: readonly { body: string | null }[],
): FacebookInboxMessage[] {
  const out = new Map<string, FacebookInboxMessage>();
  for (const response of responses) {
    if (!response.body) continue;
    const parsed = parsePayload(response.body);
    if (parsed !== null) walk(parsed, {}, out);
  }
  return [...out.values()];
}
