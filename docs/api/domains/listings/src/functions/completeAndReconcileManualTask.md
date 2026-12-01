# Function: completeAndReconcileManualTask()

> **completeAndReconcileManualTask**(`tx`, `taskId`, `submittedExternalUrl?`): `Promise`\<\{ `alreadyCompleted`: `boolean`; `newListingStatus?`: `string`; `reconciled`: `boolean`; `taskId`: `string`; \}\>

Atomically marks an open manual task completed (from the PWA or a signed ntfy 1-tap action)
and immediately reconciles the parent `channel_listings` row in the same transaction.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### taskId

`string`

### submittedExternalUrl?

`string` \| `null`

## Returns

`Promise`\<\{ `alreadyCompleted`: `boolean`; `newListingStatus?`: `string`; `reconciled`: `boolean`; `taskId`: `string`; \}\>
