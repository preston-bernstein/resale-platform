import { UpstreamError, ValidationError } from '#generic/errors.js';
import { HTTP_STATUS } from '#generic/http.js';
import { createJsonHttpClient } from '#generic/httpClient.js';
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

interface DiscogsApiRelease {
  id: number;
  title?: string;
  year?: number;
  artists?: Array<{ name?: string }>;
  formats?: Array<{ name?: string }>;
  labels?: Array<{ name?: string; catno?: string }>;
}

function firstTrimmed(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function firstNamed(items?: ReadonlyArray<{ name?: string }>): string | null {
  return firstTrimmed(items?.[0]?.name);
}

function mapDiscogsRelease(body: DiscogsApiRelease): DiscogsLookupResult {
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
  if (typeof rawData !== 'object' || rawData === null) return null;
  const entry = (
    rawData as Record<
      string,
      {
        title?: string;
        authors?: Array<{ name?: string }>;
        publishers?: Array<{ name?: string }>;
      }
    >
  )[`ISBN:${isbn}`];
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
  if (
    typeof body !== 'object' ||
    body === null ||
    typeof (body as { id?: unknown }).id !== 'number'
  ) {
    throw new UpstreamError('Discogs', 'malformed release payload');
  }
  return mapDiscogsRelease(body as DiscogsApiRelease);
}

/**
 * Decoupled Open Library ISBN lookup helper powered by generic HTTP client + `isbn3`.
 */
export async function lookupBookByIsbn(
  rawIsbn: string,
  fetchImpl: typeof fetch = fetch,
): Promise<IsbnLookupResult | null> {
  const isbn = normalizeIsbn(rawIsbn);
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
