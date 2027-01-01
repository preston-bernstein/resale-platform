import { describe, expect, it } from 'vitest';
import { createFakeSidecar } from '#test/fakeSidecar.js';
import { createSidecarClient } from '../../src/automation/sidecarClient.js';

describe('sidecar sign-up steps', () => {
  it('reads the private steps for the channel', async () => {
    const fake = createFakeSidecar();
    const client = createSidecarClient({
      channel: 'poshmark',
      baseUrl: 'http://sidecar.test',
      fetchImpl: fake.fetch,
    });
    const steps = await client.signupSteps();
    expect(steps.at(-1)).toMatchObject({ id: 'create-account', submit: true });
    expect(fake.calls[0]?.path).toBe('/v1/marketplace/signup/poshmark');
  });
});
