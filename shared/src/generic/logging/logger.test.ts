import { Writable } from 'node:stream';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import {
  createLogger,
  LOG_SCHEMA_VERSION,
  LOGGER_REDACT_PATHS,
  newRunId,
  stripUrlQueryStrings,
} from './logger.js';

function createMemorySink() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      const text = chunk.toString().trim();
      if (text) lines.push(JSON.parse(text) as Record<string, unknown>);
      cb();
    },
  });
  return { lines, stream };
}

it('emits schema_version, ISO ts, string level, service, event, err_type, and scrubs secrets/URL queries', () => {
  const sink = createMemorySink();
  const log = createLogger('resale-worker', { destination: sink.stream });

  log.info({ event: 'worker.tick.completed', run_id: 'run-1', count: 3 }, 'tick finished');
  log.warn('plain message without explicit event');
  const err = new Error(
    'upstream failed at https://api.ebay.com/token?apikey=secret123 with Bearer supersecretjwt999',
  );
  err.name = 'UpstreamError';
  log.error({ event: 'upstream.failed', err, apiKey: 'raw-secret' }, 'request failed');

  expect(sink.lines).toHaveLength(3);

  const [first, second, third] = sink.lines;
  expect(first).toMatchObject({
    schema_version: LOG_SCHEMA_VERSION,
    level: 'info',
    service: 'resale-worker',
    event: 'worker.tick.completed',
    run_id: 'run-1',
    count: 3,
    msg: 'tick finished',
  });
  expect(String(first?.['ts'])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(first?.['time']).toBeUndefined();

  // Missing event falls back to app.log so Alloy/Loki parse counters never treat valid JSON as malformed
  expect(second).toMatchObject({
    schema_version: 1,
    level: 'warn',
    event: 'app.log',
    msg: 'plain message without explicit event',
  });

  expect(third).toMatchObject({
    level: 'error',
    event: 'upstream.failed',
    err_type: 'UpstreamError',
    apiKey: '[REDACTED]',
  });
  const errObj = third?.['err'] as Record<string, unknown>;
  expect(errObj['type']).toBe('UpstreamError');
  expect(String(errObj['message'])).not.toContain('secret123');
  expect(String(errObj['message'])).not.toContain('supersecretjwt999');
  expect(String(errObj['message'])).toContain('https://api.ebay.com/token');
});

it('mints sortable run IDs, honors inherited RUN_ID, and strips URL query strings', () => {
  const fixed = new Date('2026-12-01T16:00:00.000Z');
  expect(newRunId(undefined, fixed)).toMatch(/^run-20261201T160000Z-[0-9a-f]{8}$/);
  expect(newRunId('run-inherited-42', fixed)).toBe('run-inherited-42');
  expect(stripUrlQueryStrings('GET https://example.com/hook?token=abc&x=1 failed')).toBe(
    'GET https://example.com/hook failed',
  );
  expect(LOGGER_REDACT_PATHS).toContain('req.headers.authorization');
});

it('gives every line one run_id and maps pino level names to the shared vocabulary', () => {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      chunks.push(chunk.toString().trim());
      cb();
    },
  });
  const log = createLogger('resale-worker', { destination: stream, level: 'trace' });

  log.info('no run_id on the call');
  log.info({ run_id: 'run-tick' }, 'call run_id wins');
  log.fatal('down');
  log.trace('detail');

  expect(chunks[0]).toMatch(/"run_id":"run-/);
  expect(chunks[1]?.match(/"run_id"/g)).toHaveLength(1);
  expect(chunks[1]).toContain('"run_id":"run-tick"');
  expect(chunks[2]).toContain('"level":"critical"');
  expect(chunks[3]).toContain('"level":"debug"');
});

it('removes the query string from any URL inside a message', async () => {
  await fc.assert(
    fc.property(fc.webUrl(), fc.stringMatching(/^[a-z0-9]{8,20}$/), (url, secret) => {
      // WHY: a quote or bracket inside a URL ends the match, as it ends a URL in prose.
      fc.pre(!/["'<>]/.test(url));
      expect(stripUrlQueryStrings(`GET ${url}?k=${secret} failed`)).toBe(`GET ${url} failed`);
    }),
  );
});
