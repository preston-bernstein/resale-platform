import type { RemoteListingState } from '#product/coreTypes.js';
import type { AutomationRecipe } from './automationRecipeTypes.js';

const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;

/** Case-insensitive substring check against a recipe's lowercase marker list. */
export function containsMarker(content: string, markers: readonly string[]): boolean {
  const text = content.toLowerCase();
  return markers.some((marker) => text.includes(marker));
}

/**
 * Reads a public listing page: a missing page or an "ended" marker means the listing is gone,
 * a "sold" marker means sold, anything else counts as active. The price is not read.
 */
export function classifyRemoteState(
  recipe: AutomationRecipe,
  page: { status: number; content: string },
): RemoteListingState {
  const gone = page.status === HTTP_NOT_FOUND || page.status === HTTP_GONE;
  if (gone || containsMarker(page.content, recipe.remoteState.endedMarkers)) {
    return { exists: false, status: 'ended', priceCents: null };
  }
  if (containsMarker(page.content, recipe.remoteState.soldMarkers)) {
    return { exists: true, status: 'sold', priceCents: null };
  }
  return { exists: true, status: 'active', priceCents: null };
}

/** Pulls the listing id out of a listing URL, or null when the pattern does not match. */
export function extractListingId(recipe: AutomationRecipe, url: string): string | null {
  return new RegExp(recipe.listingIdPattern).exec(url)?.[1] ?? null;
}
