# Function: parseRetryAfterMs()

> **parseRetryAfterMs**(`headers`): `number` \| `null`

Parses standard RFC 7231 `Retry-After` header (delta-seconds or HTTP-date)
into milliseconds (clamped to `[1000ms, 24h]`), or returns `null` when absent/blank.

## Parameters

### headers

`Headers`

## Returns

`number` \| `null`
