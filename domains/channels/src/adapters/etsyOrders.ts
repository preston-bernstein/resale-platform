import { formatISO, fromUnixTime } from 'date-fns';
import { fractionToCents } from '#generic/money/money.js';
import type { NormalizedOrder, OrderSyncPort } from '../types.js';
import { assertValidSinceDate, type ChannelHttpClient } from './httpClient.js';
import { etsyReceiptsSchema } from './salesSchemas.js';

const MS_PER_SECOND = 1000;

export function buildEtsyOrderSyncPort(etsy: ChannelHttpClient, shopBase: string): OrderSyncPort {
  return {
    async fetchRecentOrders(token, since): Promise<NormalizedOrder[]> {
      assertValidSinceDate(since);
      const minCreated = Math.floor(since.getTime() / MS_PER_SECOND);
      const data = await etsy.jsonOrNull(
        token,
        `${shopBase}/receipts?min_created=${minCreated}`,
        etsyReceiptsSchema,
      );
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

function formatReceiptDate(createTimestamp: number): string {
  const date = Number.isFinite(createTimestamp) ? fromUnixTime(createTimestamp) : new Date();
  return formatISO(date, { representation: 'date' });
}
