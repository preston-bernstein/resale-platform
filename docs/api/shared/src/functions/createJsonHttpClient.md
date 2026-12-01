# Function: createJsonHttpClient()

> **createJsonHttpClient**(`options?`): [`JsonHttpFetch`](../type-aliases/JsonHttpFetch.md)

Product-agnostic resilient HTTP client wrapper powered by `ky` (MIT).
Keeps `throwHttpErrors: true` internally so `ky` executes configured status-code retries,
then unwraps `HTTPError` responses so callers receive every HTTP `Response` cleanly.

## Parameters

### options?

[`JsonHttpClientOptions`](../interfaces/JsonHttpClientOptions.md) = `{}`

## Returns

[`JsonHttpFetch`](../type-aliases/JsonHttpFetch.md)
