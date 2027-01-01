import { z } from 'zod';

export const sidecarCodeByStatus: Readonly<Record<number, string>> = {
  404: 'SIDECAR_NOT_FOUND',
  504: 'SIDECAR_TIMEOUT',
  422: 'SIDECAR_REJECTED',
};
export const contextSchema = z.object({ context_id: z.string().min(1) });
export const pageSchema = z.object({ page_id: z.string().min(1) });
export const navigatedSchema = z.object({ status: z.number(), url: z.string() });
export const contentSchema = z.object({ content: z.string() });
export const clickedSchema = z.object({ url: z.string() });
export const uploadedSchema = z.object({ uploaded: z.number() });

export interface SidecarTransport {
  call: (method: string, path: string, body?: unknown) => Promise<Response>;
  json: <T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown) => Promise<T>;
}

const stepSchema = z.object({
  id: z.string().min(1),
  action: z.enum(['navigate', 'fill', 'click', 'upload', 'wait']),
  url: z.string().optional(),
  selector: z.string().optional(),
  value: z.string().optional(),
  waitMs: z.number().int().nonnegative().optional(),
  submit: z.boolean().optional(),
  sensitive: z.boolean().optional(),
});

export const marketplaceRecipeSchema = z.object({
  channel: z.enum(['poshmark', 'mercari', 'depop', 'grailed']),
  verification: z.object({ status: z.literal('unverified'), note: z.string() }),
  origin: z.string(),
  botWallMarkers: z.array(z.string()),
  challengeMarkers: z.array(z.string()),
  loggedInMarkers: z.array(z.string()),
  listingIdPattern: z.string(),
  listingUrl: z.string(),
  pacing: z.object({ windowHours: z.number(), cap: z.number() }),
  probe: z.array(stepSchema),
  login: z.array(stepSchema),
  operations: z.object({
    create: z.array(stepSchema).optional(),
    update_price: z.array(stepSchema).optional(),
    update_details: z.array(stepSchema).optional(),
    pause: z.array(stepSchema).optional(),
    resume: z.array(stepSchema).optional(),
    delist: z.array(stepSchema).optional(),
  }),
  remoteState: z.object({ soldMarkers: z.array(z.string()), endedMarkers: z.array(z.string()) }),
});

export const signupSchema = z.object({ channel: z.string(), steps: z.array(stepSchema).min(1) });

type CleanRecipe<T> = T extends readonly (infer Item)[]
  ? readonly CleanRecipe<Item>[]
  : T extends object
    ? { readonly [Key in keyof T]: Exclude<CleanRecipe<T[Key]>, undefined> }
    : T;

export type MarketplaceRecipeStep = CleanRecipe<z.infer<typeof stepSchema>>;
export type MarketplaceRecipe = CleanRecipe<z.infer<typeof marketplaceRecipeSchema>>;

export interface MarketplaceRecipeOptions {
  readonly verification: MarketplaceRecipe['verification'];
  readonly priceStep: MarketplaceRecipeStep;
}

export interface RecipeSpec {
  readonly channel: MarketplaceRecipe['channel'];
  readonly origin: string;
  readonly createPath: string;
  readonly editPath: string;
  readonly listingPath: string;
  readonly listingIdPattern: string;
  readonly pacing: MarketplaceRecipe['pacing'];
  readonly supportsPause: boolean;
}

export const RECIPE_SPECS = {
  poshmark: {
    channel: 'poshmark',
    origin: 'https://poshmark.com',
    createPath: '/create-listing',
    editPath: '/edit-listing/{{listingId}}',
    listingPath: '/listing/{{listingId}}',
    listingIdPattern: '/listing/([^/?#]+)',
    pacing: { windowHours: 24, cap: 40 },
    supportsPause: true,
  },
  mercari: {
    channel: 'mercari',
    origin: 'https://www.mercari.com',
    createPath: '/sell/',
    editPath: '/sell/edit/{{listingId}}/',
    listingPath: '/us/item/{{listingId}}/',
    listingIdPattern: '/item/([^/?#]+)',
    pacing: { windowHours: 24, cap: 30 },
    supportsPause: true,
  },
  depop: {
    channel: 'depop',
    origin: 'https://www.depop.com',
    createPath: '/products/create/',
    editPath: '/products/edit/{{listingId}}/',
    listingPath: '/products/{{listingId}}/',
    listingIdPattern: '/products/([^/?#]+)',
    pacing: { windowHours: 24, cap: 20 },
    supportsPause: false,
  },
  grailed: {
    channel: 'grailed',
    origin: 'https://www.grailed.com',
    createPath: '/sell/new',
    editPath: '/listings/{{listingId}}/edit',
    listingPath: '/listings/{{listingId}}',
    listingIdPattern: '/listings/([^/?#]+)',
    pacing: { windowHours: 24, cap: 20 },
    supportsPause: false,
  },
} as const satisfies Record<string, RecipeSpec>;
