import ky from 'ky';

const NTFY_HEALTH_TIMEOUT_MS = 3_000;

export async function checkNtfyHealth(
  baseUrl: string,
  token?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status?: number; detail: string }> {
  const url = `${baseUrl.replace(/\/+$/, '')}/v1/health`;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  try {
    const res = await ky.get(url, {
      headers,
      timeout: NTFY_HEALTH_TIMEOUT_MS,
      retry: 0,
      throwHttpErrors: false,
      fetch: fetchImpl,
    });
    return res.ok
      ? { ok: true, status: res.status, detail: `ntfy healthy (${res.status})` }
      : { ok: false, status: res.status, detail: `ntfy health check returned HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}
