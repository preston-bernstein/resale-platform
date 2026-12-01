import { formatISO, fromUnixTime } from 'date-fns';
import { fractionToCents } from '#generic/money.js';
import type { NormalizedOrder, OrderSyncPort } from '../types.js';
import { assertValidSinceDate, type ChannelHttpClient } from './httpClient.js';

const MS_PER_SECOND = 1000;

function formatReceiptDate(createTimestamp: number): string {
  const date = Number.isFinite(createTimestamp) ? fromUnixTime(createTimestamp) : new Date();
  return formatISO(date, { representation: 'date' });
}

export function buildEtsyOrderSyncPort(etsy: ChannelHttpClient, shopBase: string): OrderSyncPort {
  return {
    async fetchRecentOrders(token, since): Promise<NormalizedOrder[]> {
      assertValidSinceDate(since);
      const minCreated = Math.floor(since.getTime() / MS_PER_SECOND);
      const data = await etsy.jsonOrNull<{
        results?: Array<{
          receipt_id: number;
          is_paid: boolean;
          create_timestamp: number;
          transactions?: Array<{
            transaction_id?: number;
            listing_id: number;
            price?: { amount: number; divisor: number };
          }>;
        }>;
      }>(token, `${shopBase}/receipts?min_created=${minCreated}`);
      const out: NormalizedOrder[] = [];
      for (const r of data?.results ?? []) {
        const saleDate = formatReceiptDate(r.create_timestamp);
        for (const t of r.transactions ?? []) {
          out.push({
            externalOrderId: `${r.receipt_id}:${t.transaction_id ?? t.listing_id}`,
            externalListingId: String(t.listing_id),
            salePriceCents: fractionToCents(t.price?.amount, t.price?.divisor) ?? 0,
            saleDate,
            paid: r.is_paid,
          });
        }
      }
      return out;
    },
  };
}
