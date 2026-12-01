# Function: processClaimedSyncJob()

> **processClaimedSyncJob**(`tx`, `jobId`, `channelListingId`, `executor?`): `Promise`\<`"completed"` \| `"awaiting_manual"` \| `"dead_letter"`\>

Processes a claimed sync job inside a tenant-pinned transaction: marks `assisted`
listings `awaiting_manual`, fails orphaned jobs non-retryably, or executes/completes API jobs.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### jobId

`number`

### channelListingId

`string`

### executor?

[`SyncJobExecutor`](../type-aliases/SyncJobExecutor.md)

## Returns

`Promise`\<`"completed"` \| `"awaiting_manual"` \| `"dead_letter"`\>
