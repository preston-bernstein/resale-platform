import { buildMarketplaceRecipes } from '#product/marketplaceRecipes.js';
import {
  type AutomatedChannel,
  type AutomationRecipe,
  FILL_PRICE_STEP,
  UNVERIFIED_NOTE,
} from './automationRecipeTypes.js';

/**
 * Local contract fixtures for generated docs and tests. Production reads the site steps from the
 * private marketplace manager. Pacing caps stay local so gates need no sidecar request inside a
 * database transaction.
 */
export const AUTOMATION_RECIPES: Readonly<Record<AutomatedChannel, AutomationRecipe>> =
  buildMarketplaceRecipes({
    verification: { status: 'unverified', note: UNVERIFIED_NOTE },
    priceStep: FILL_PRICE_STEP,
  });

export function isAutomatedChannel(channel: string): channel is AutomatedChannel {
  return Object.hasOwn(AUTOMATION_RECIPES, channel);
}
