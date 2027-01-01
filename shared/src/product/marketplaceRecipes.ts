import {
  type MarketplaceRecipe,
  type MarketplaceRecipeOptions,
  type MarketplaceRecipeStep,
  RECIPE_SPECS,
  type RecipeSpec,
} from './marketplaceRecipeSchema.js';

function nav(id: string, url: string): MarketplaceRecipeStep {
  return { id, action: 'navigate', url };
}

function fill(id: string, selector: string, value: string): MarketplaceRecipeStep {
  return { id, action: 'fill', selector, value };
}

function secret(id: string, selector: string, value: string): MarketplaceRecipeStep {
  return { ...fill(id, selector, value), sensitive: true };
}

function click(id: string, selector: string): MarketplaceRecipeStep {
  return { id, action: 'click', selector };
}

function submit(id: string, selector: string): MarketplaceRecipeStep {
  return { ...click(id, selector), submit: true };
}

function upload(id: string, selector: string): MarketplaceRecipeStep {
  return { id, action: 'upload', selector };
}

function editNav(spec: RecipeSpec): MarketplaceRecipeStep {
  return nav('open-edit', `${spec.origin}${spec.editPath}`);
}

function createSteps(
  spec: RecipeSpec,
  price: MarketplaceRecipeStep,
): readonly MarketplaceRecipeStep[] {
  return [
    nav('open-sell', `${spec.origin}${spec.createPath}`),
    upload('photos', 'input[type="file"]'),
    fill('title', '#title', '{{title}}'),
    fill('description', '#description', '{{description}}'),
    price,
    submit('publish', '#publish'),
  ];
}

function updateSteps(
  spec: RecipeSpec,
  price: MarketplaceRecipeStep,
): readonly MarketplaceRecipeStep[] {
  return [editNav(spec), price, submit('save', '#save')];
}

function detailSteps(spec: RecipeSpec): readonly MarketplaceRecipeStep[] {
  return [
    editNav(spec),
    fill('title', '#title', '{{title}}'),
    fill('description', '#description', '{{description}}'),
    submit('save', '#save'),
  ];
}

function delistSteps(spec: RecipeSpec): readonly MarketplaceRecipeStep[] {
  return [editNav(spec), click('delete', '#delete'), submit('confirm', '#confirm')];
}

function operations(
  spec: RecipeSpec,
  price: MarketplaceRecipeStep,
): MarketplaceRecipe['operations'] {
  const result: Partial<
    Record<keyof MarketplaceRecipe['operations'], readonly MarketplaceRecipeStep[]>
  > = {
    create: createSteps(spec, price),
    update_price: updateSteps(spec, price),
    update_details: detailSteps(spec),
    delist: delistSteps(spec),
  };
  if (spec.supportsPause) {
    result.pause = [editNav(spec), submit('pause', '#pause')];
    result.resume = [editNav(spec), submit('resume', '#resume')];
  }
  return result;
}

function recipe(spec: RecipeSpec, options: MarketplaceRecipeOptions): MarketplaceRecipe {
  return {
    channel: spec.channel,
    verification: options.verification,
    origin: spec.origin,
    botWallMarkers: ['access denied', 'attention required'],
    challengeMarkers: ['verify you are human', 'verification code'],
    loggedInMarkers: ['marketplace'],
    listingIdPattern: spec.listingIdPattern,
    listingUrl: `${spec.origin}${spec.listingPath}`,
    pacing: spec.pacing,
    probe: [nav('home', `${spec.origin}/`), nav('create-page', `${spec.origin}${spec.createPath}`)],
    login: [
      nav('open-login', `${spec.origin}/login`),
      secret('user', '#username', '{{username}}'),
      secret('pass', '#password', '{{password}}'),
      submit('sign-in', '#login'),
    ],
    operations: operations(spec, options.priceStep),
    remoteState: {
      soldMarkers: ['sold'],
      endedMarkers: ['item not found', 'not found', 'no longer available'],
    },
  };
}

type FixtureChannel = keyof typeof RECIPE_SPECS;

/** Build local contract fixtures for generated docs and tests. */
export function buildMarketplaceRecipes(
  options: MarketplaceRecipeOptions,
): Readonly<Record<FixtureChannel, MarketplaceRecipe>> {
  return {
    poshmark: recipe(RECIPE_SPECS.poshmark, options),
    mercari: recipe(RECIPE_SPECS.mercari, options),
    depop: recipe(RECIPE_SPECS.depop, options),
    grailed: recipe(RECIPE_SPECS.grailed, options),
  };
}
