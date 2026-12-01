# Function: enqueueSyncJob()

> **enqueueSyncJob**(`tx`, `params`): `Promise`\<\{ `id?`: `number`; `inserted`: `boolean`; \}\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### channelListingId

`string`

#### idempotencyKey

`string`

#### jobType

[`SyncJobType`](../type-aliases/SyncJobType.md)

#### priority?

`number`

#### runAfter?

`Date`

## Returns

`Promise`\<\{ `id?`: `number`; `inserted`: `boolean`; \}\>
