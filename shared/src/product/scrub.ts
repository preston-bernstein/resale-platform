import {
  DEFAULT_SCRUB_MAX_LENGTH,
  redactSecrets,
  type SecretPattern,
} from '../generic/logging/scrub.js';

export const MARKETPLACE_SECRET_PATTERNS: readonly SecretPattern[] = [
  // WHY: Etsy OAuth uses keystring:shared_secret pairs that generic Bearer redaction misses.
  {
    pattern: /\b[a-z0-9]{20,}:[a-z0-9]{10,}\b/gi,
    replacement: '[REDACTED_API_KEY]',
  },
  // WHY: eBay tokens use v^1.1# prefixes with punctuation outside standard JWT/hex patterns.
  {
    pattern: /v\^1\.1#[^\s"'`,;&]+/g,
    replacement: '[REDACTED_EBAY_TOKEN]',
  },
];

/**
 * Strips generic OAuth/HTTP secrets plus marketplace-specific tokens (eBay `v^1.1#`, Etsy `key:secret`)
 * before persisting raw provider errors to PostgreSQL (`last_error`) or logs.
 */
export function scrubSecrets(input: string, maxLength = DEFAULT_SCRUB_MAX_LENGTH): string {
  return redactSecrets(input, { extraPatterns: MARKETPLACE_SECRET_PATTERNS, maxLength });
}
