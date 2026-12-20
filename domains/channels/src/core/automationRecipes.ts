import type { AutomatedChannel, AutomationRecipe } from './automationRecipeTypes.js';
import { DEPOP_RECIPE } from './recipeDepop.js';
import { GRAILED_RECIPE } from './recipeGrailed.js';
import { MERCARI_RECIPE } from './recipeMercari.js';
import { POSHMARK_RECIPE } from './recipePoshmark.js';

export const AUTOMATION_RECIPES: Readonly<Record<AutomatedChannel, AutomationRecipe>> = {
  poshmark: POSHMARK_RECIPE,
  mercari: MERCARI_RECIPE,
  depop: DEPOP_RECIPE,
  grailed: GRAILED_RECIPE,
};

export function isAutomatedChannel(channel: string): channel is AutomatedChannel {
  return Object.hasOwn(AUTOMATION_RECIPES, channel);
}
