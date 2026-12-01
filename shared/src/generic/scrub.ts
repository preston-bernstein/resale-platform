export interface SecretPattern {
  pattern: RegExp;
  replacement: string;
}

const DEFAULT_SECRET_PATTERNS: readonly SecretPattern[] = [
  {
    pattern: /([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)[^@\s/]+@/gi,
    replacement: '$1[REDACTED]@',
  },
  {
    pattern: /\b(Bearer|Basic|OAuth)\s+[A-Za-z0-9._~+/-]+=*/gi,
    replacement: '$1 [REDACTED]',
  },
  {
    pattern: /\b(Discogs\s+token=)\s*[A-Za-z0-9._~+/-]+=*/gi,
    replacement: '$1[REDACTED]',
  },
  {
    pattern:
      /("(?:access_token|accessToken|refresh_token|refreshToken|client_secret|clientSecret|api_key|apiKey|password|cookie|x-api-key|x-auth-token|authorization|verification_secret|token|secret)"\s*:\s*)"[^"]*"/gi,
    replacement: '$1"[REDACTED]"',
  },
  {
    pattern: /\b(cookie)\s*:\s*[^\r\n]+/gi,
    replacement: '$1: [REDACTED]',
  },
  {
    pattern:
      /\b(access_token|accessToken|refresh_token|refreshToken|client_secret|clientSecret|password|x-api-key|x-auth-token|api_key|apiKey|token|secret)\s*[:=]\s*[^\s,;'"&]+/gi,
    replacement: '$1=[REDACTED]',
  },
  {
    pattern: /\b(authorization)\s*:(?!\s*(?:Bearer|Basic|OAuth|Discogs)\b)\s*[^\r\n,;]+/gi,
    replacement: '$1: [REDACTED]',
  },
];

/**
 * Product-agnostic secret redactor for logs and error persistence.
 * Accepts optional domain-specific `extraPatterns` and enforces a `maxLength` cap.
 */
export const DEFAULT_SCRUB_MAX_LENGTH = 500;
const ELLIPSIS_LENGTH = 3;

export function redactSecrets(
  input: string,
  options?: { extraPatterns?: readonly SecretPattern[]; maxLength?: number },
): string {
  const maxLength = Math.max(0, options?.maxLength ?? DEFAULT_SCRUB_MAX_LENGTH);
  let out = input;
  for (const { pattern, replacement } of DEFAULT_SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  if (options?.extraPatterns) {
    for (const { pattern, replacement } of options.extraPatterns) {
      out = out.replace(pattern, replacement);
    }
  }
  if (out.length <= maxLength) return out;
  if (maxLength <= ELLIPSIS_LENGTH) return out.slice(0, maxLength);
  return `${out.slice(0, maxLength - ELLIPSIS_LENGTH)}...`;
}
