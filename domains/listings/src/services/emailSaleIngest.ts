import type { DbClient } from '#generic/db.js';
import type { AlertSink } from '#generic/ntfy.js';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import {
  type ParsedSaleNotification,
  parseSaleNotificationEmail,
} from '../core/emailSaleParser.js';
import {
  type ActiveItemMatchRow,
  queryActiveItemsForEmailMatch,
} from '../repo/listingExportRepo.js';
import { recordExternalSaleAndFanout, type SaleFanoutResult } from './delistFanout.js';

export interface IngestSaleEmailParams {
  messageId: string;
  from: string;
  subject: string;
  text: string;
  receivedAt?: string | undefined;
  alertSink: AlertSink;
  alertLinks?: AlertLinkBuilder | undefined;
}

export interface IngestSaleEmailResult {
  status:
    | 'ignored_not_sale'
    | 'unmatched'
    | 'ambiguous'
    | 'sold_and_fanned_out'
    | 'conflict_double_sale'
    | 'ignored_already_same_channel';
  parsed: ParsedSaleNotification | null;
  matchedItemId?: string;
  candidateItemIds?: string[];
  fanout?: SaleFanoutResult;
}

/**
 * Ingests a user-owned marketplace sale notification email, resolves an unambiguous active item,
 * and triggers the atomic 1-of-1 sale + cross-channel delist fan-out engine.
 */
export async function ingestSaleNotificationEmail(
  tx: DbClient,
  params: IngestSaleEmailParams,
): Promise<IngestSaleEmailResult> {
  const parsed = parseSaleNotificationEmail(params, new Date());
  if (!parsed) return { status: 'ignored_not_sale', parsed: null };
  const activeItems = await queryActiveItemsForEmailMatch(tx);
  const candidates = findMatchingCandidates(
    activeItems,
    parsed.itemTitleHint,
    `${params.subject}\n${params.text}`,
  );
  if (candidates.length === 0) return { status: 'unmatched', parsed };
  if (candidates.length > 1) {
    return { status: 'ambiguous', parsed, candidateItemIds: candidates.map((c) => c.id) };
  }
  const matched = candidates[0];
  if (!matched) return { status: 'unmatched', parsed };
  const fanout = await recordExternalSaleAndFanout(
    tx,
    {
      itemId: matched.id,
      winningChannel: parsed.channel,
      salePriceCents: parsed.salePriceCents ?? matched.listing_price_cents ?? 0,
      saleDate: parsed.saleDate,
      externalOrderRef: parsed.externalOrderRef ?? `email:${params.messageId.trim()}`,
    },
    params.alertSink,
    params.alertLinks,
  );
  return { status: fanout.outcome, parsed, matchedItemId: matched.id, fanout };
}

function normalizeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findMatchingCandidates(
  items: readonly ActiveItemMatchRow[],
  titleHint: string,
  fullText: string,
): ActiveItemMatchRow[] {
  const urlMatch = items.filter((item) =>
    item.external_urls.some((url) => url && fullText.includes(url)),
  );
  if (urlMatch.length > 0) return urlMatch;
  const normHint = normalizeTitle(titleHint);
  if (!normHint) return [];
  const exact = items.filter((item) => normalizeTitle(item.title) === normHint);
  if (exact.length > 0) return exact;
  return items.filter((item) => {
    const normTitle = normalizeTitle(item.title);
    return normTitle.includes(normHint) || normHint.includes(normTitle);
  });
}
