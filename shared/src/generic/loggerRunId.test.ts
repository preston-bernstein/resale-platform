import { Writable } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
import { createLogger, newRunId } from './logger.js';

afterEach(() => vi.unstubAllEnvs());

it('does not read RUN_ID from the environment', () => {
  vi.stubEnv('RUN_ID', 'run-from-env');
  expect(newRunId()).toMatch(/^run-\d{8}T\d{6}Z-[0-9a-f]{8}$/);
});

it('writes the run id it is given on every line', () => {
  const lines: string[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  createLogger('t', { destination, runId: 'run-edge-1' }).info('hello');
  expect(JSON.parse(lines[0] ?? '{}')).toMatchObject({ run_id: 'run-edge-1' });
});
