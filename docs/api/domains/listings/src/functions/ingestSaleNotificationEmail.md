# Function: ingestSaleNotificationEmail()

> **ingestSaleNotificationEmail**(`tx`, `params`): `Promise`\<[`IngestSaleEmailResult`](../interfaces/IngestSaleEmailResult.md)\>

Ingests a user-owned marketplace sale notification email, resolves an unambiguous active item,
and triggers the atomic 1-of-1 sale + cross-channel delist fan-out engine.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

[`IngestSaleEmailParams`](../interfaces/IngestSaleEmailParams.md)

## Returns

`Promise`\<[`IngestSaleEmailResult`](../interfaces/IngestSaleEmailResult.md)\>
