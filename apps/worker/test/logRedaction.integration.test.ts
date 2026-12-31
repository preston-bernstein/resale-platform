import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import type { DbPool } from '#generic/db.js';
import { createWebhookIngressApp } from '../../webhook-ingress/src/webhookIngressServer.js';
import { createOperatorApiApp } from '../src/operatorApi.js';

const EBAY_TOKEN = 'v^1.1#i^1#r^0#abc.def';
const ETSY_PAIR = 'abcdefghij0123456789:secretpart01';

/** A pool whose readiness query fails with a provider error that carries marketplace tokens. */
const leakyPool = {
  query: () => {
    return Promise.reject(new Error(`upstream rejected ${EBAY_TOKEN} and ${ETSY_PAIR}`));
  },
} as unknown as DbPool;

function createSink() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      chunks.push(chunk.toString());
      cb();
    },
  });
  return { text: () => chunks.join(''), stream };
}

describe('marketplace tokens never reach service logs', () => {
  it.each([
    ['resale-worker', createOperatorApiApp],
    [
      'webhook-ingress',
      (pool: DbPool, options: { logDestination: Writable }) =>
        createWebhookIngressApp({ pool, ...options }),
    ],
  ] as const)('%s redacts eBay and Etsy tokens in err.message', async (_service, build) => {
    const sink = createSink();
    const app = await build(leakyPool, { logDestination: sink.stream });
    await app.inject({ method: 'GET', url: '/readyz' });
    await app.close();

    expect(sink.text()).toContain('probe.readyz.failed');
    expect(sink.text()).not.toContain(EBAY_TOKEN);
    expect(sink.text()).not.toContain(ETSY_PAIR);
  });
});
