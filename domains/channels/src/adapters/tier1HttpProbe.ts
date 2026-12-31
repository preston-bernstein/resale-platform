import type { ProbeOutcome, ProbeSpec } from '../core/tier1ProbeSpecs.js';
import { jsonObject } from './wireTypes.js';

const PROBE_TIMEOUT_MS = 10_000;

export async function runHttpProbe(
  probe: ProbeSpec,
  fetchImpl?: typeof fetch,
): Promise<ProbeOutcome> {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  const startedAt = Date.now();
  try {
    const res = await fetchFn(probe.url, {
      method: 'GET',
      headers: probe.headers,
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - startedAt;
    const body = jsonObject.parse(await res.json().catch(() => ({})));
    return {
      ok: res.ok,
      httpStatus: res.status,
      label: res.ok ? probe.parseLabel(body) : null,
      latencyMs,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: null,
      label: null,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
