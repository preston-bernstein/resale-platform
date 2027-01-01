import { buildMarketplaceRecipes } from '#product/marketplaceRecipes.js';

/**
 * In-memory stand-in for the stealth sidecar HTTP API (`/v1/...`), shaped like the fakes in
 * scraper-commons' own sidecar tests: it records every call, tracks open contexts and pages so
 * tests can prove cleanup, and can be told to fail a route or miss a selector.
 */
interface FakePageSpec {
  status?: number;
  content?: string;
}

export interface FakeSidecarOptions {
  pages?: Readonly<Record<string, FakePageSpec>>;
  token?: string;
  /** Selectors that never resolve: the fake answers 504 operation_timeout. */
  missingSelectors?: readonly string[];
  /** Route (`METHOD /v1/path-prefix`) to answer with a fixed failure status. */
  failRoute?: { match: string; status: number };
  /** URL the page reports after any click. */
  urlAfterClick?: string;
}

interface FakeSidecarCall {
  method: string;
  path: string;
  body: Record<string, unknown> | null;
  authorization: string | null;
}

export interface FakeSidecar {
  fetch: typeof fetch;
  calls: FakeSidecarCall[];
  openContexts: Set<string>;
  openPages: Set<string>;
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const errorBody = (status: number, type: string): Response =>
  json(status, { error: { type, message: `fake ${type}` } });

type Body = Record<string, unknown> | null;

class FakeState {
  readonly calls: FakeSidecarCall[] = [];
  readonly openContexts = new Set<string>();
  readonly openPages = new Set<string>();
  readonly pageUrls = new Map<string, string>();
  counter = 0;

  constructor(readonly options: FakeSidecarOptions) {}

  nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }
}

type PageHandler = (state: FakeState, pageId: string, body: Body) => Response;

const PAGE_HANDLERS: Readonly<Record<string, PageHandler>> = {
  navigate: (state, pageId, body) => {
    const url = String(body?.['url']);
    state.pageUrls.set(pageId, url);
    return json(200, { status: state.options.pages?.[url]?.status ?? 200, url });
  },
  content: (state, pageId) =>
    json(200, { content: state.options.pages?.[state.pageUrls.get(pageId) ?? '']?.content ?? '' }),
  click: (state, pageId) => {
    const url = state.options.urlAfterClick ?? state.pageUrls.get(pageId) ?? '';
    state.pageUrls.set(pageId, url);
    return json(200, { url });
  },
  upload: (_state, _pageId, body) => {
    const files = body?.['files'];
    return json(200, { uploaded: Array.isArray(files) ? files.length : 0 });
  },
  fill: () => json(200, {}),
};

function pageAction(state: FakeState, pageId: string, action: string, body: Body): Response {
  const selector = typeof body?.['selector'] === 'string' ? body['selector'] : '';
  if (state.options.missingSelectors?.includes(selector)) {
    return errorBody(504, 'operation_timeout');
  }
  const handler = PAGE_HANDLERS[action];
  return handler ? handler(state, pageId, body) : errorBody(404, 'not_found');
}

function createContext(state: FakeState): Response {
  const id = state.nextId('ctx');
  state.openContexts.add(id);
  return json(201, { context_id: id });
}

function createPage(state: FakeState): Response {
  const id = state.nextId('page');
  state.openPages.add(id);
  return json(201, { page_id: id });
}

function closeContext(state: FakeState, contextId: string): Response {
  state.openContexts.delete(contextId);
  state.openPages.clear();
  return new Response(null, { status: 204 });
}

const RECIPES: Readonly<Record<string, unknown>> = buildMarketplaceRecipes({
  verification: {
    status: 'unverified',
    note: 'Selectors and URLs were written from general knowledge of the site. They have not been verified against the live site or a logged-in account.',
  },
  priceStep: { id: 'price', action: 'fill', selector: 'input[name="price"]', value: '{{price}}' },
});

function recipeRoute(method: string, path: string): Response | null {
  const match = /^GET \/v1\/marketplace\/recipes\/([a-z0-9_]+)$/.exec(`${method} ${path}`);
  if (!match) return null;
  const found = RECIPES[match[1] ?? ''];
  return found === undefined ? errorBody(404, 'not_found') : json(200, found);
}

const SIGNUP_STEPS = [
  { id: 'open-signup', action: 'navigate', url: 'https://poshmark.com/signup' },
  { id: 'email', action: 'fill', selector: '#email', value: '{{email}}' },
  { id: 'password', action: 'fill', selector: '#password', value: '{{password}}', sensitive: true },
  { id: 'create-account', action: 'click', selector: '#create', submit: true },
];

function signupRoute(method: string, path: string): Response | null {
  if (`${method} ${path}` !== 'GET /v1/marketplace/signup/poshmark') return null;
  return json(200, { channel: 'poshmark', steps: SIGNUP_STEPS });
}

function route(state: FakeState, method: string, path: string, body: Body): Response {
  const key = `${method} ${path}`;
  if (key === 'POST /v1/contexts') return createContext(state);
  if (/^POST \/v1\/contexts\/[^/]+\/pages$/.test(key)) return createPage(state);
  const closing = /^DELETE \/v1\/contexts\/([^/]+)$/.exec(key);
  if (closing) return closeContext(state, closing[1] ?? '');
  const page = /^[A-Z]+ \/v1\/pages\/([^/]+)\/([a-z]+)$/.exec(key);
  const pageId = page?.[1] ?? '';
  if (!page || !state.openPages.has(pageId)) return errorBody(404, 'not_found');
  return pageAction(state, pageId, page[2] ?? '', body);
}

async function readBody(req: Request): Promise<Body> {
  if (req.method === 'GET' || req.method === 'DELETE') return null;
  const text = await req.text();
  return text ? (JSON.parse(text) as Record<string, unknown>) : null;
}

export function createFakeSidecar(options: FakeSidecarOptions = {}): FakeSidecar {
  const state = new FakeState(options);
  const fakeFetch: typeof fetch = async (input, init) => {
    const req = new Request(input, init);
    const path = new URL(req.url).pathname;
    const body = await readBody(req);
    const authorization = req.headers.get('authorization');
    state.calls.push({ method: req.method, path, body, authorization });
    if (options.token && authorization !== `Bearer ${options.token}`) {
      return errorBody(401, 'unauthorized');
    }
    const failing = options.failRoute;
    if (failing && `${req.method} ${path}`.startsWith(failing.match)) {
      return errorBody(
        failing.status,
        failing.status === 429 ? 'capacity_exceeded' : 'internal_error',
      );
    }
    const recipe = recipeRoute(req.method, path) ?? signupRoute(req.method, path);
    if (recipe) return recipe;
    return route(state, req.method, path, body);
  };
  return {
    fetch: fakeFetch,
    calls: state.calls,
    openContexts: state.openContexts,
    openPages: state.openPages,
  };
}
