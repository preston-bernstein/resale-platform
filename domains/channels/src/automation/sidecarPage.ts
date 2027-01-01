import type { SidecarClient, SidecarProfile } from './sidecarClient.js';

/**
 * Opens a context and page, runs `work`, and always closes the context, also when `work` or
 * page creation throws. A failed close is returned as `cleanupFailed` (the sidecar's idle reaper
 * closes the context later) so it never hides the result or the original error.
 */
export async function withSidecarPage<T>(
  client: SidecarClient,
  profile: SidecarProfile,
  work: (pageId: string) => Promise<T>,
): Promise<{ value: T; cleanupFailed: boolean }> {
  const contextId = await client.createContext(profile);
  let outcome: { ok: true; value: T } | { ok: false; error: unknown };
  try {
    const pageId = await client.createPage(contextId);
    outcome = { ok: true, value: await work(pageId) };
  } catch (error) {
    outcome = { ok: false, error };
  }
  const cleanupFailed = await client.closeContext(contextId).then(
    () => false,
    () => true,
  );
  if (!outcome.ok) throw outcome.error;
  return { value: outcome.value, cleanupFailed };
}
