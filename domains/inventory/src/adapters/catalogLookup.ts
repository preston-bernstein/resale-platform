import { z } from 'zod';
import { UpstreamError, unwrap, ValidationError } from '#generic/errors.js';
import { HTTP_STATUS } from '#generic/http/http.js';
import { createJsonHttpClient } from '#generic/http/httpClient.js';
import { normalizeIsbn } from '../core/isbn.js';

const OPEN_LIBRARY_BOOKS_URL = 'https://openlibrary.org/api/books';
const DISCOGS_RELEASES_URL = 'https://api.discogs.com/releases';
const INTAKE_HTTP_TIMEOUT_MS = 10_000;

export interface IsbnLookupResult {
  isbn: string;
  title: string;
  author: string;
  publisher: string | null;
}

export interface DiscogsLookupResult {
  discogsReleaseId: number;
  artist: string;
  releaseTitle: string;
  format: string;
  label: string | null;
  catalogNumber: string | null;
  releaseYear: number | null;
}

// WHY: a catalog field of the wrong type is dropped, so one odd field does not fail the lookup.
const lenient = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const named = lenient(z.array(z.object({ name: lenient(z.string()) })));

const discogsReleaseSchema = z.object({
  id: z.number(),
  title: lenient(z.string()),
  year: lenient(z.number()),
  artists: named,
  formats: named,
  labels: lenient(z.array(z.object({ name: lenient(z.string()), catno: lenient(z.string()) }))),
});

const openLibraryReplySchema = z.record(z.string(), z.unknown());
const openLibraryBookSchema = z.object({
  title: lenient(z.string()),
  authors: named,
  publishers: named,
});

/**
 * Decoupled Open Library ISBN lookup helper powered by generic HTTP client + `isbn3`.
 */
export async function lookupBookByIsbn(
  rawIsbn: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IsbnLookupResult | null> {
  const isbn = unwrap(normalizeIsbn(rawIsbn));
  const http = createJsonHttpClient({
    defaultHeaders: { Accept: 'application/json' },
    timeoutMs: INTAKE_HTTP_TIMEOUT_MS,
    fetchImpl,
  });
  const res = await http(`${OPEN_LIBRARY_BOOKS_URL}?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  if (!res.ok) {
    throw new UpstreamError('Open Library', `lookup failed (${res.status})`, {
      status: res.status,
    });
  }
  return parseOpenLibraryEntry(await res.json(), isbn);
}

/**
 * Decoupled Discogs release lookup helper for fast music_media intake powered by `ky`.
 */
export async function lookupDiscogsRelease(
  releaseId: number,
  userAgent: string,
  token?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DiscogsLookupResult | null> {
  if (!Number.isSafeInteger(releaseId) || releaseId <= 0) {
    throw new ValidationError(`Invalid Discogs release ID: ${releaseId}`, { releaseId });
  }
  if (!userAgent.trim()) {
    throw new ValidationError('Discogs User-Agent header must be non-empty');
  }
  const http = createJsonHttpClient({
    defaultHeaders: {
      'User-Agent': userAgent.trim(),
      Accept: 'application/json',
      ...(token ? { Authorization: `Discogs token=${token}` } : {}),
    },
    timeoutMs: INTAKE_HTTP_TIMEOUT_MS,
    fetchImpl,
  });
  const res = await http(`${DISCOGS_RELEASES_URL}/${releaseId}`);
  if (res.status === HTTP_STATUS.NOT_FOUND) return null;
  if (!res.ok) {
    throw new UpstreamError('Discogs', `release lookup failed (${res.status})`, {
      status: res.status,
    });
  }
  return parseDiscogsReleaseBody(await res.json());
}

function firstTrimmed(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function firstNamed(items?: readonly { name?: string | undefined }[]): string | null {
  return firstTrimmed(items?.[0]?.name);
}

function mapDiscogsRelease(body: z.infer<typeof discogsReleaseSchema>): DiscogsLookupResult {
  const firstLabel = body.labels?.[0];
  return {
    discogsReleaseId: body.id,
    artist: firstNamed(body.artists) ?? 'Unknown Artist',
    releaseTitle: firstTrimmed(body.title) ?? 'Untitled',
    format: firstNamed(body.formats) ?? 'LP',
    label: firstTrimmed(firstLabel?.name),
    catalogNumber: firstTrimmed(firstLabel?.catno),
    releaseYear: typeof body.year === 'number' && body.year > 0 ? body.year : null,
  };
}

function parseOpenLibraryEntry(rawData: unknown, isbn: string): IsbnLookupResult | null {
  const reply = openLibraryReplySchema.safeParse(rawData);
  if (!reply.success) return null;
  const entry = openLibraryBookSchema.safeParse(reply.data[`ISBN:${isbn}`]).data;
  const title = firstTrimmed(entry?.title);
  if (!title) return null;
  return {
    isbn,
    title,
    author: firstNamed(entry?.authors) ?? 'Unknown Author',
    publisher: firstNamed(entry?.publishers),
  };
}

function parseDiscogsReleaseBody(body: unknown): DiscogsLookupResult {
  const parsed = discogsReleaseSchema.safeParse(body);
  if (!parsed.success) throw new UpstreamError('Discogs', 'malformed release payload');
  return mapDiscogsRelease(parsed.data);
}
