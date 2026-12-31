import { describe, expect, it } from 'vitest';
import { lookupBookByIsbn, lookupDiscogsRelease } from './catalogLookup.js';

const answering =
  (body: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

describe('catalog replies are validated field by field', () => {
  it('ignores Discogs fields of the wrong type', async () => {
    const found = await lookupDiscogsRelease(
      1,
      'agent/1.0',
      undefined,
      answering({ id: 1, title: 42, artists: 'nobody', year: '1999' }),
    );
    expect(found).toMatchObject({
      artist: 'Unknown Artist',
      releaseTitle: 'Untitled',
      releaseYear: null,
    });
  });

  it('treats a book whose title is not text as not found', async () => {
    const body = { 'ISBN:9780134685991': { title: 7 } };
    await expect(lookupBookByIsbn('9780134685991', answering(body))).resolves.toBeNull();
  });
});
