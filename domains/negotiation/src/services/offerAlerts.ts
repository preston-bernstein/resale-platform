import type { DbClient } from '#generic/db.js';
import { formatUsd } from '#generic/money.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import { listOpenItemThreads } from '../repo/threadRepo.js';

export async function countAndNotifyCompetingChannels(
  tx: DbClient,
  itemId: string,
  alertSink?: AlertSink,
  alertLinks?: AlertLinkBuilder,
): Promise<number> {
  const open = await listOpenItemThreads(tx, itemId);
  const distinct = new Set(open.map((r) => r.channel)).size;
  if (distinct >= 2) {
    const compareUrl = alertLinks?.itemOffersUrl?.(itemId);
    const body = open
      .map(
        (r) =>
          `- ${r.channel}: ${r.latest_buyer_offer_cents != null ? formatUsd(r.latest_buyer_offer_cents) : 'N/A'}`,
      )
      .join('\n');
    await trySendAlert(alertSink, {
      title: `Competing offers on ${distinct} channels!`,
      body,
      priority: 'high',
      tags: ['moneybag'],
      ...(compareUrl
        ? {
            clickUrl: compareUrl,
            actions: [{ action: 'view', label: 'Compare Offers', url: compareUrl }],
          }
        : {}),
    });
  }
  return distinct;
}
