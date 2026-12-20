import { DEPOP_RECIPE } from './recipes/depop.js';
import { GRAILED_RECIPE } from './recipes/grailed.js';
import { MERCARI_RECIPE } from './recipes/mercari.js';
import { POSHMARK_RECIPE } from './recipes/poshmark.js';
import type { AutomatedChannel, AutomationRecipe } from './recipeTypes.js';

export const AUTOMATION_RECIPES: Readonly<Record<AutomatedChannel, AutomationRecipe>> = {
  poshmark: POSHMARK_RECIPE,
  mercari: MERCARI_RECIPE,
  depop: DEPOP_RECIPE,
  grailed: GRAILED_RECIPE,
};

export function isAutomatedChannel(channel: string): channel is AutomatedChannel {
  return Object.hasOwn(AUTOMATION_RECIPES, channel);
}
