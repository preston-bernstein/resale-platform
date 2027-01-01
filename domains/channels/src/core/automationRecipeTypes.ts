/**
 * Recipes are data: one engine runs a per-marketplace list of steps. Nothing here talks to
 * a browser. Selectors are authored by hand and are NOT verified against the live site.
 */
export const AUTOMATED_CHANNELS = [
  'poshmark',
  'mercari',
  'depop',
  'grailed',
  'fb_marketplace',
] as const;
export type AutomatedChannel = (typeof AUTOMATED_CHANNELS)[number];

export type AutomationOperation =
  'create' | 'update_price' | 'update_details' | 'pause' | 'resume' | 'delist';

export type StepAction = 'navigate' | 'fill' | 'click' | 'upload' | 'wait';

export interface RecipeStep {
  readonly id: string;
  readonly action: StepAction;
  /** Navigate target. May hold `{{var}}` placeholders. */
  readonly url?: string;
  /** Static CSS or text selector. Never templated, so a value cannot rewrite it. */
  readonly selector?: string;
  /** Text typed by a `fill` step. May hold `{{var}}` placeholders. */
  readonly value?: string;
  readonly waitMs?: number;
  /** The step that commits the change. A dry run stops before it. */
  readonly submit?: boolean;
  /** The value is a credential: reports show `<redacted>` instead. */
  readonly sensitive?: boolean;
  /** A missing selector or timeout is skipped instead of failing the run. */
  readonly optional?: boolean;
}

export interface AutomationRecipe {
  readonly channel: AutomatedChannel;
  readonly verification: { readonly status: 'unverified'; readonly note: string };
  readonly origin: string;
  /** Lowercase text that, when seen in page content, means a bot wall. */
  readonly botWallMarkers: readonly string[];
  /**
   * Lowercase text a person sees when a captcha or two-factor prompt needs them. Page source
   * also holds script and style names such as `recaptcha`, so never list those here.
   */
  readonly challengeMarkers: readonly string[];
  /** Lowercase text only a signed-in page shows. */
  readonly loggedInMarkers: readonly string[];
  /** Regex with one capture group: the listing id inside a listing URL. */
  readonly listingIdPattern: string;
  /** Public listing URL, with a `{{listingId}}` placeholder. */
  readonly listingUrl: string;
  readonly pacing: { readonly windowHours: number; readonly cap: number };
  /** Public pages only: used to check the site is reachable through the VPN. */
  readonly probe: readonly RecipeStep[];
  readonly login: readonly RecipeStep[];
  readonly operations: Readonly<Partial<Record<AutomationOperation, readonly RecipeStep[]>>>;
  readonly remoteState: {
    readonly soldMarkers: readonly string[];
    readonly endedMarkers: readonly string[];
  };
}

export const UNVERIFIED_NOTE =
  'Selectors and URLs were written from general knowledge of the site. They have not been verified against the live site or a logged-in account.';

/** The price field on the marketplaces whose form names it `price`. */
export const FILL_PRICE_STEP: RecipeStep = {
  id: 'price',
  action: 'fill',
  selector: 'input[name="price"]',
  value: '{{price}}',
};
