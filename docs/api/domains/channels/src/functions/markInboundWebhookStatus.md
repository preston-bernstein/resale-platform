# Function: markInboundWebhookStatus()

> **markInboundWebhookStatus**(`tx`, `webhookId`, `status`): `Promise`\<`void`\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### webhookId

`number`

### status

`"processed"` \| `"ignored"` \| `"dead_letter"`

## Returns

`Promise`\<`void`\>
