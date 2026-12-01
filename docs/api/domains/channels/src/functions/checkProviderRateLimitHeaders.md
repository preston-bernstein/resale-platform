# Function: checkProviderRateLimitHeaders()

> **checkProviderRateLimitHeaders**(`channel`, `headers`): `void`

Inspects standard `Retry-After` (both delta-seconds and RFC 7231 HTTP-date)
or Discogs `X-Discogs-Ratelimit-Remaining` headers and throws
`ConnectorRateLimitedError` before triggering upstream bans.

## Parameters

### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

### headers

`Headers`

## Returns

`void`
