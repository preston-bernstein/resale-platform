import { vi } from 'vitest';

/**
 * A canned response: a JSON body (status 200) or a ready `Response`.
 * @public
 */
export type MockReply = unknown;

/** Path prefix (optionally `METHOD /path`) mapped to its reply; the first matching entry wins. */
export type MockRoutes = readonly (readonly [string, MockReply])[];

/** Replaces `fetch` with a router over `routes`; unknown URLs answer `{}`. */
export function mockApi(routes: MockRoutes) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = urlOf(input);
    const method = init?.method ?? 'GET';
    const hit = routes.find(([key]) => matches(key, method, url));
    return Promise.resolve(toResponse(hit ? hit[1] : {}));
  });
}

const SERVER_ERROR = 500;

/** A failing API reply with the operator API's `{ message }` error shape. */
export function apiError(message: string, status = SERVER_ERROR): Response {
  return new Response(JSON.stringify({ message }), { status });
}

/** The parsed JSON bodies of every request sent with `method` to a URL starting with `path`. */
export function sentBodies(spy: ReturnType<typeof mockApi>, method: string, path: string): unknown[] {
  return spy.mock.calls
    .filter(([url, init]) => urlOf(url).startsWith(path) && init?.method === method)
    .map(([, init]) => parsedBody(init?.body));
}

function matches(key: string, method: string, url: string): boolean {
  const [first, rest] = key.split(' ');
  return rest === undefined ? url.startsWith(key) : first === method && url.startsWith(rest);
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

function parsedBody(body: BodyInit | null | undefined): unknown {
  return typeof body === 'string' && body ? (JSON.parse(body) as unknown) : undefined;
}

function toResponse(reply: MockReply): Response {
  return reply instanceof Response ? reply : new Response(JSON.stringify(reply));
}
