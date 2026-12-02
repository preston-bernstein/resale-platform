# Function: failOrRescheduleSyncJob()

> **failOrRescheduleSyncJob**(`tx`, `jobId`, `rawError`, `options?`): `Promise`\<`"dead_letter"` \| `"pending"`\>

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

`Promise`\<`"dead_letter"` \| `"pending"`\>
