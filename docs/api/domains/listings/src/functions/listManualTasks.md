# Function: listManualTasks()

> **listManualTasks**(`tx`, `status?`, `limit?`): `Promise`\<[`ManualTaskListRow`](../interfaces/ManualTaskListRow.md)[]\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### status?

`"all"` \| `"open"` \| `"completed"` = `'open'`

### limit?

`number` = `DEFAULT_TASK_LIMIT`

## Returns

`Promise`\<[`ManualTaskListRow`](../interfaces/ManualTaskListRow.md)[]\>
