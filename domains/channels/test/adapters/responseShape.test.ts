import { describe, expect, it } from 'vitest';
import { createEbayAdapter } from '../../src/adapters/ebay.js';
import { createReverbAdapter } from '../../src/adapters/reverb.js';
import { createSidecarClient } from '../../src/automation/sidecarClient.js';

const answering =
  (body: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

describe('marketplace and sidecar replies are validated', () => {
  it('rejects an order list whose items have no order id', async () => {
    const ebay = createEbayAdapter({ fetchImpl: answering({ orders: [{ lineItems: [] }] }) });
    await expect(ebay.orderSyncPort!.fetchRecentOrders('t', new Date(0))).rejects.toMatchObject({
      message: expect.stringContaining('orders.0.orderId') as string,
    });
  });

  it('rejects a reply of the wrong type without echoing its values', async () => {
    const reverb = createReverbAdapter({ fetchImpl: answering({ orders: 'private-value' }) });
    const err = await reverb
      .orderSyncPort!.fetchRecentOrders('t', new Date(0))
      .catch((e: unknown) => e as Error);
    expect(String((err as Error).message)).toContain('orders');
    expect(String((err as Error).message)).not.toContain('private-value');
  });

  it('rejects a sidecar reply with no context id', async () => {
    const client = createSidecarClient({
      channel: 'poshmark',
      baseUrl: 'http://sidecar.test',
      fetchImpl: answering({}),
    });
    await expect(client.createContext({ namespace: 'n' })).rejects.toMatchObject({
      message: expect.stringContaining('context_id') as string,
    });
  });
});
