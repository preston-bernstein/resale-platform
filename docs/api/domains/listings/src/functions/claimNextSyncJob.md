# Function: claimNextSyncJob()

> **claimNextSyncJob**(`tx`, `leaseSeconds?`): `Promise`\<[`ClaimedSyncJob`](../interfaces/ClaimedSyncJob.md) \| `null`\>

Claims the highest-priority runnable job using `FOR UPDATE SKIP LOCKED` +
per-listing serialization (`SAVEPOINT`-guarded `23505` retry) as `resale_worker_dispatcher`.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### leaseSeconds?

`number` = `DEFAULT_LEASE_SECONDS`

## Returns

`Promise`\<[`ClaimedSyncJob`](../interfaces/ClaimedSyncJob.md) \| `null`\>
