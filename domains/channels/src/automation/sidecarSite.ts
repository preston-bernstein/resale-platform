import type { ChannelId } from '#product/coreTypes.js';
import {
  marketplaceRecipeSchema,
  type SidecarTransport,
  signupSchema,
} from '#product/marketplaceRecipeSchema.js';
import type { AutomationRecipe } from '../core/automationRecipeTypes.js';

export interface SiteApi {
  recipe: () => Promise<AutomationRecipe>;
  signupSteps: () => Promise<AutomationRecipe['login']>;
}

/** The private site knowledge the sidecar serves for one marketplace. */
export function siteApi(channel: ChannelId, transport: SidecarTransport): SiteApi {
  const path = (kind: string) => `/v1/marketplace/${kind}/${encodeURIComponent(channel)}`;
  return {
    recipe: () =>
      transport.json('GET', path('recipes'), marketplaceRecipeSchema) as Promise<AutomationRecipe>,
    signupSteps: async () => {
      const { steps } = await transport.json('GET', path('signup'), signupSchema);
      return steps as AutomationRecipe['login'];
    },
  };
}
