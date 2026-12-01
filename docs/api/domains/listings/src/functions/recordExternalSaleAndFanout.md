# Function: recordExternalSaleAndFanout()

> **recordExternalSaleAndFanout**(`tx`, `input`, `alertSink`): `Promise`\<[`SaleFanoutResult`](../interfaces/SaleFanoutResult.md)\>

1-of-1 Anti-Double-Sell Engine (Feature Spec 04):
Atomically locks `inventory.items` to `Sold`, detects cross-channel collisions,
queues priority-1 API delists, and fires urgent ntfy + manual_tasks for assisted channels.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### input

[`ExternalSaleInput`](../interfaces/ExternalSaleInput.md)

### alertSink

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

## Returns

`Promise`\<[`SaleFanoutResult`](../interfaces/SaleFanoutResult.md)\>
