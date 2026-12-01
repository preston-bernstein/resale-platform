import { describe, expect, it } from 'vitest';
import { InMemoryAlertSink, NtfyClient, trySendAlert } from './ntfy.js';

describe('shared/generic/ntfy', () => {
  it('publishes ntfy JSON notifications with Unicode titles, auth, priority, tags, actions, and retries', async () => {
    const captured: Array<{ url: string; headers: Headers; json: Record<string, unknown> }> = [];
    const stubFetch: typeof fetch = async (input) => {
      const req = input as Request;
      captured.push({
        url: req.url,
        headers: req.headers,
        json: JSON.parse(await req.text()) as Record<string, unknown>,
      });
      return new Response('ok', { status: 200 });
    };

    const client = new NtfyClient('http://ntfy.local/', 'resale alerts', 'tk_secret', stubFetch);
    await client.send({
      title: 'Urgent Delist — Stratocaster 🎸\nLine 2',
      body: 'Item sold on eBay',
      priority: 'urgent',
      tags: ['rotating_light', 'moneybag'],
      clickUrl: 'https://homelab.local/items/1',
      actions: [
        { action: 'view', label: 'Open, now; please', url: 'https://homelab.local/items/1' },
        { action: 'http', label: 'Ack', url: 'https://homelab.local/ack' },
        { action: 'http', label: 'Poll', url: 'https://homelab.local/poll', method: 'GET' },
      ],
    });

    expect(captured).toHaveLength(1);
    expect(captured[0]!.url).toBe('http://ntfy.local/');
    expect(captured[0]!.headers.get('authorization')).toBe('Bearer tk_secret');
    expect(captured[0]!.json).toEqual({
      topic: 'resale alerts',
      title: 'Urgent Delist — Stratocaster 🎸\nLine 2',
      message: 'Item sold on eBay',
      priority: 5,
      tags: ['rotating_light', 'moneybag'],
      click: 'https://homelab.local/items/1',
      actions: [
        { action: 'view', label: 'Open, now; please', url: 'https://homelab.local/items/1' },
        { action: 'http', label: 'Ack', url: 'https://homelab.local/ack', method: 'POST' },
        { action: 'http', label: 'Poll', url: 'https://homelab.local/poll', method: 'GET' },
      ],
    });

    // Non-OK error handling on non-retryable 400 (fast failure without backoff)
    const errFetch: typeof fetch = async () => new Response('fail', { status: 400 });
    const errClient = new NtfyClient('http://ntfy.local', 'alerts', undefined, errFetch);
    await expect(errClient.send({ title: 'Hi', body: 'Body' })).rejects.toThrow(
      /ntfy publish failed with status 400/,
    );
    const blankTopicClient = new NtfyClient('http://ntfy.local///', '   ', undefined, errFetch);
    await expect(blankTopicClient.send({ title: 'Hi', body: 'Body' })).rejects.toThrow(
      /topic must be non-empty/,
    );
  });

  it('records alerts in InMemoryAlertSink and swallows errors cleanly in trySendAlert', async () => {
    const mem = new InMemoryAlertSink();
    expect(await trySendAlert(undefined, { title: 't', body: 'b' })).toBeUndefined();
    expect(await trySendAlert(mem, { title: 't', body: 'b' })).toBeUndefined();
    expect(mem.messages).toHaveLength(1);

    const failing = {
      async send() {
        throw new Error('ntfy offline');
      },
    };
    expect(await trySendAlert(failing, { title: 't', body: 'b' })).toBe('ntfy offline');

    const nonErrFailing = {
      send() {
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        return Promise.reject('string_err');
      },
    };
    expect(await trySendAlert(nonErrFailing, { title: 't', body: 'b' })).toBe('string_err');
  });
});
