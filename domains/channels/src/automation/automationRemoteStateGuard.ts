import { containsMarker } from '../core/automationMarkers.js';
import type { AutomationRecipe } from '../core/automationRecipeTypes.js';
import { ConnectorPlatformError } from '../core/errors.js';

/** A bot wall page says nothing about the listing, so reading its state must fail. */
export function containsMarkerBlocker(recipe: AutomationRecipe, content: string): void {
  if (containsMarker(content, recipe.botWallMarkers)) {
    throw new ConnectorPlatformError(recipe.channel, 'BOT_WALL', 'marketplace served a bot wall');
  }
}
