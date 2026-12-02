import { dollarsToCents } from '#generic/money.js';
import type { ChannelId } from '#product/coreTypes.js';

export interface SaleNotificationEmailInput {
  from: string;
  subject: string;
  text: string;
  receivedAt?: string;
}

export interface ParsedSaleNotification {
  channel: ChannelId;
  itemTitleHint: string;
  salePriceCents: number | null;
  externalOrderRef: string | null;
  saleDate: string;
}

const SENDER_CHANNEL_PATTERNS: ReadonlyArray<readonly [RegExp, ChannelId]> = [
  [/poshmark\.com/i, 'poshmark'],
  [/mercari\.com/i, 'mercari'],
  [/depop\.com/i, 'depop'],
  [/grailed\.com/i, 'grailed'],
  [/swappa\.com/i, 'swappa'],
  [/vinted\./i, 'vinted'],
  [/facebookmail\.com|facebook\.com/i, 'fb_marketplace'],
  [/offerup\.com/i, 'offerup'],
  [/craigslist\.org/i, 'craigslist'],
  [/ebay\.com/i, 'ebay'],
  [/reverb\.com/i, 'reverb'],
  [/etsy\.com/i, 'etsy'],
  [/discogs\.com/i, 'discogs'],
];

const SALE_SIGNAL_RE =
  /\b(you made a sale|your item sold|item sold|listing sold|order confirmed|sold on |order #\S+|you sold )\b/i;

const QUOTED_TITLE_RE = /["“]([^"”]{3,140})["”]/;
const LABELED_ITEM_RE = /(?:^|\n)\s*(?:item|listing|product|sold)\s*:\s*([^\n]{3,140})/i;
const SUBJECT_COLON_RE = /sold(?:\s+on\s+\w+)?\s*:\s*(.+)$/i;
const PRICE_RE = /\$\s*([0-9]{1,6}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/;
const ORDER_REF_RE =
  /(?:order(?:\s+id|\s+number)?|transaction)\s*(?:#|:)?\s*([A-Za-z0-9_-]{3,64})/i;
const ISO_DATE_PREFIX_LEN = 10;

function detectChannel(from: string, subject: string): ChannelId | null {
  for (const [pattern, channel] of SENDER_CHANNEL_PATTERNS) {
    if (pattern.test(from)) return channel;
  }
  for (const [pattern, channel] of SENDER_CHANNEL_PATTERNS) {
    if (pattern.test(subject)) return channel;
  }
  return null;
}

function extractTitleHint(subject: string, text: string): string {
  const quoted = QUOTED_TITLE_RE.exec(subject) ?? QUOTED_TITLE_RE.exec(text);
  if (quoted?.[1]) return quoted[1].trim();
  const labeled = LABELED_ITEM_RE.exec(text);
  if (labeled?.[1]) return labeled[1].trim();
  const afterColon = SUBJECT_COLON_RE.exec(subject);
  if (afterColon?.[1]) return afterColon[1].trim();
  return subject.trim();
}

function extractPriceCents(subject: string, text: string): number | null {
  const match = PRICE_RE.exec(text) ?? PRICE_RE.exec(subject);
  if (!match?.[1]) return null;
  const numeric = Number(match[1].replaceAll(',', ''));
  return Number.isFinite(numeric) ? dollarsToCents(numeric) : null;
}

function resolveSaleDate(receivedAt?: string): string {
  const parsed = receivedAt ? new Date(receivedAt) : new Date();
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return safe.toISOString().slice(0, ISO_DATE_PREFIX_LEN);
}

/**
 * Pure deterministic parser for user-owned marketplace sale notification emails.
 * Returns `null` for non-sale messages (likes, promos, shares, or unrecognized senders).
 */
export function parseSaleNotificationEmail(
  input: SaleNotificationEmailInput,
): ParsedSaleNotification | null {
  const channel = detectChannel(input.from, input.subject);
  if (!channel) return null;
  const combined = `${input.subject}\n${input.text}`;
  if (!SALE_SIGNAL_RE.test(combined)) return null;
  const itemTitleHint = extractTitleHint(input.subject, input.text);
  if (!itemTitleHint) return null;
  const orderMatch = ORDER_REF_RE.exec(combined);
  return {
    channel,
    itemTitleHint,
    salePriceCents: extractPriceCents(input.subject, input.text),
    externalOrderRef: orderMatch?.[1]?.trim() ?? null,
    saleDate: resolveSaleDate(input.receivedAt),
  };
}
