# Function: listQueuedInboundWebhooks()

> **listQueuedInboundWebhooks**(`tx`, `limit?`): `Promise`\<[`QueuedInboundWebhookRow`](../interfaces/QueuedInboundWebhookRow.md)[]\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### limit?

`number` = `DEFAULT_WEBHOOK_BATCH`

## Returns

`Promise`\<[`QueuedInboundWebhookRow`](../interfaces/QueuedInboundWebhookRow.md)[]\>
