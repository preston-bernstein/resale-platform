# Function: ingestVerifiedWebhook()

> **ingestVerifiedWebhook**(`params`): `Promise`\<[`WebhookIngestResult`](../interfaces/WebhookIngestResult.md)\>

Isolated public webhook ingestion handler (runs strictly under `webhook_ingestor` role!).

## Parameters

### params

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### pathToken

`string`

#### pool

[`DbPool`](../../../../shared/src/interfaces/DbPool.md)

#### rawBody

`Buffer`

#### resolveEbayPublicKey?

[`PublicKeyResolver`](../type-aliases/PublicKeyResolver.md)

#### signatureHeader

`string` \| `undefined`

#### timestampHeader?

`string`

## Returns

`Promise`\<[`WebhookIngestResult`](../interfaces/WebhookIngestResult.md)\>
