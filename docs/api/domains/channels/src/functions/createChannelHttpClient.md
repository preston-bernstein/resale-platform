# Function: createChannelHttpClient()

> **createChannelHttpClient**(`options`): [`ChannelHttpClient`](../interfaces/ChannelHttpClient.md)

Marketplace-aware wrapper over generic `createJsonHttpClient` adding per-call auth headers,
HTTP 429 & rate-limit header handling, opt-in 404 passthrough (`jsonOrNull`/`mutate` only),
and secret-scrubbed `ConnectorPlatformError`.

## Parameters

### options

[`ChannelHttpClientOptions`](../interfaces/ChannelHttpClientOptions.md)

## Returns

[`ChannelHttpClient`](../interfaces/ChannelHttpClient.md)
