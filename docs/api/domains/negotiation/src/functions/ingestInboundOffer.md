# Function: ingestInboundOffer()

> **ingestInboundOffer**(`tx`, `input`, `alertSink?`, `alertLinks?`): `Promise`\<[`IngestedOfferResult`](../interfaces/IngestedOfferResult.md)\>

Idempotently ingests an inbound offer into `negotiation.threads` (bumping OCC `version`)
and appends an immutable row to `negotiation.offer_events`.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### input

[`IngestOfferInput`](../interfaces/IngestOfferInput.md)

### alertSink?

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

### alertLinks?

[`AlertLinkBuilder`](../../../../shared/src/interfaces/AlertLinkBuilder.md)

## Returns

`Promise`\<[`IngestedOfferResult`](../interfaces/IngestedOfferResult.md)\>
