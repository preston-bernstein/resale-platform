import { describe, expect, it } from 'vitest';
import { viewEvents } from '../../src/core/accountFlow.js';

const running = {
  id: 1,
  channel: 'poshmark',
  flow_id: 'f1',
  action: 'sign_in',
  state: 'running' as const,
  code: null,
  message: null,
  created_at: new Date(0),
};
const HOUR = 3_600_000;

describe('viewEvents', () => {
  it('calls a long running flow interrupted and leaves a young one alone', () => {
    expect(viewEvents([running], new Date(HOUR))[0]).toMatchObject({
      state: 'failed',
      code: 'INTERRUPTED',
    });
    expect(viewEvents([running], new Date(1000))[0]?.state).toBe('running');
  });

  it('keeps the start of a flow that ended', () => {
    const ended = { ...running, id: 2, state: 'succeeded' as const };
    expect(viewEvents([ended, running], new Date(HOUR))[1]?.state).toBe('running');
  });
});
