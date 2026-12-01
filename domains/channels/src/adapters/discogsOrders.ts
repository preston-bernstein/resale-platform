import { dollarsToCents } from '#generic/money.js';
import type { NormalizedOrder, OrderSyncPort } from '../types.js';
import {
  assertValidSinceDate,
  type ChannelHttpClient,
  parseValidDate,
  toIsoDateOnly,
} from './httpClient.js';

export function buildDiscogsOrderSyncPort(discogs: ChannelHttpClient): OrderSyncPort {
  return {
    async fetchRecentOrders(token, since): Promise<NormalizedOrder[]> {
      assertValidSinceDate(since);
      const data = await discogs.jsonOrNull<{
        orders?: Array<{
          id: string;
          status: string;
          last_activity: string;
          items?: Array<{ id: number; price?: { value?: number } }>;
        }>;
      }>(token, '/marketplace/orders?sort=last_activity&sort_order=desc');
      const out: NormalizedOrder[] = [];
      for (const o of data?.orders ?? []) {
        const activityDate = parseValidDate(o.last_activity);
        if (activityDate && activityDate.getTime() < since.getTime()) continue;
        const paid = ['Payment Received', 'In Progress', 'Shipped'].includes(o.status);
        const saleDate = toIsoDateOnly(o.last_activity);
        for (const item of o.items ?? []) {
          out.push({
            externalOrderId: `${o.id}:${item.id}`,
            externalListingId: String(item.id),
            salePriceCents: dollarsToCents(item.price?.value) ?? 0,
            saleDate,
            paid,
          });
        }
      }
      return out;
    },
  };
}
