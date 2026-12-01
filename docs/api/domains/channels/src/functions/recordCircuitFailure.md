# Function: recordCircuitFailure()

> **recordCircuitFailure**(`tx`, `connectionId`, `rawError`): `Promise`\<\{ `circuitState`: `"closed"` \| `"open"`; `consecutiveFailures`: `number`; \}\>

Increments consecutive upstream 5xx/network failures; opens circuit at 5 failures
with exponential cool-off (1m → 5m → 15m).

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### connectionId

`string`

### rawError

`string`

## Returns

`Promise`\<\{ `circuitState`: `"closed"` \| `"open"`; `consecutiveFailures`: `number`; \}\>
