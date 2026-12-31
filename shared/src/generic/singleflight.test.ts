import { describe, expect, it } from 'vitest';
import { Singleflight } from './singleflight.js';

describe('shared/generic/singleflight', () => {
  it('coalesces concurrent calls per key and cleans up after both resolve and reject', async () => {
    const sf = new Singleflight<string>();
    let runs = 0;

    const [a, b, c] = await Promise.all([
      sf.run('k1', async () => {
        runs++;
        await new Promise((r) => setTimeout(r, 15));
        return 'ok';
      }),
      sf.run('k1', () => {
        runs++;
        return Promise.resolve('duplicate');
      }),
      sf.run('k1', () => {
        runs++;
        return Promise.resolve('duplicate2');
      }),
    ]);
    expect([a, b, c]).toEqual(['ok', 'ok', 'ok']);
    expect(runs).toBe(1);
    expect(sf.activeCount).toBe(0);

    expect(
      await sf.run('k1', () => {
        runs++;
        return Promise.resolve('fresh');
      }),
    ).toBe('fresh');
    expect(runs).toBe(2);

    await expect(
      sf.run('k2', () => {
        return Promise.reject(new Error('boom'));
      }),
    ).rejects.toThrow('boom');
    expect(sf.activeCount).toBe(0);
    expect(await sf.run('k2', () => Promise.resolve('recovered'))).toBe('recovered');

    // Synchronous throw inside fn converts to rejected Promise and cleans up map
    await expect(
      sf.run('k3', () => {
        throw new Error('sync-boom');
      }),
    ).rejects.toThrow('sync-boom');
    expect(sf.activeCount).toBe(0);
  });
});
