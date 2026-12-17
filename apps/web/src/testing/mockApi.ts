import { vi } from 'vitest';

/** A canned response: a JSON body (status 200) or a ready `Response`. */
export type MockReply = unknown;

/** Path prefix (optionally `METHOD /path`) mapped to its reply; the first matching entry wins. */
export type MockRoutes = ReadonlyArray<readonly [string, MockReply]>;

function matches(key: string, method: string, url: string): boolean {
  const [first, rest] = key.split(' ');
  return rest === undefined ? url.startsWith(key) : first === method && url.startsWith(rest);
}

function toResponse(reply: MockReply): Response {
  return reply instanceof Response ? reply : new Response(JSON.stringify(reply));
}

/** Replaces `fetch` with a router over `routes`; unknown URLs answer `{}`. */
export function mockApi(routes: MockRoutes) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const hit = routes.find(([key]) => matches(key, method, url));
    return toResponse(hit ? hit[1] : {});
  });
}

/** A failing API reply with the operator API's `{ message }` error shape. */
export function apiError(message: string, status = 500): Response {
  return new Response(JSON.stringify({ message }), { status });
}

/** The parsed JSON bodies of every request sent with `method` to a URL starting with `path`. */
export function sentBodies(spy: ReturnType<typeof mockApi>, method: string, path: string): unknown[] {
  return spy.mock.calls
    .filter(([url, init]) => String(url).startsWith(path) && init?.method === method)
    .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : undefined));
}
