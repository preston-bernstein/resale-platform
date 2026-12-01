# Function: enqueueOutboxSyncForItem()

> **enqueueOutboxSyncForItem**(`tx`, `params`): `Promise`\<`number`\>

Reacts to an `inventory.outbox_events` change (from NocoDB or PWA) by marking active
channel listings stale and enqueueing reconcile sync jobs / manual tasks automatically.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### eventId

`number`

#### eventType

`string`

#### itemId

`string`

## Returns

`Promise`\<`number`\>
