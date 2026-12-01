# Function: failOrRescheduleSyncJob()

> **failOrRescheduleSyncJob**(`tx`, `jobId`, `rawError`, `options?`): `Promise`\<`"pending"` \| `"dead_letter"`\>

Reschedules a failed job with exponential backoff, or moves to `dead_letter`
if non-retryable or max attempts reached.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### jobId

`number`

### rawError

`string`

### options?

#### cooldownUntil?

`Date`

#### retryable?

`boolean`

## Returns

`Promise`\<`"pending"` \| `"dead_letter"`\>
