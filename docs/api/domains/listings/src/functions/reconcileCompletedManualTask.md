# Function: reconcileCompletedManualTask()

> **reconcileCompletedManualTask**(`tx`, `taskId`): `Promise`\<\{ `newListingStatus?`: `string`; `reconciled`: `boolean`; \}\>

Reconciles a completed `listings.manual_tasks` row into `listings.channel_listings`
and stamps `reconciled_at = now()` atomically, guarding against stale tasks and invalid URLs.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### taskId

`string`

## Returns

`Promise`\<\{ `newListingStatus?`: `string`; `reconciled`: `boolean`; \}\>
