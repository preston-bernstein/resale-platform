import type { InventoryItem } from '@/shared/api/apiClient';

const DRAFT_PREFIX = 'Draft item';

/** A placeholder title for an item that was photographed before it was described. */
export function draftTitle(now: Date): string {
  return `${DRAFT_PREFIX} ${now.toLocaleString()}`;
}

/** True until the item has a real title and a price, so it must not be listed yet. */
export function needsDetails(item: Pick<InventoryItem, 'title' | 'listing_price_cents'>): boolean {
  return item.title.startsWith(DRAFT_PREFIX) || item.listing_price_cents === null;
}
