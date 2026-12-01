# Function: readUnprocessedOutboxBatch()

> **readUnprocessedOutboxBatch**(`tx`, `consumerName`, `limit?`): `Promise`\<[`OutboxEventRow`](../interfaces/OutboxEventRow.md)[]\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### consumerName

`string`

### limit?

`number` = `DEFAULT_OUTBOX_BATCH`

## Returns

`Promise`\<[`OutboxEventRow`](../interfaces/OutboxEventRow.md)[]\>
