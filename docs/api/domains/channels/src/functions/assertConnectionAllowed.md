# Function: assertConnectionAllowed()

> **assertConnectionAllowed**(`tx`, `connectionId`): `Promise`\<\{ `channel`: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md); `environment`: `string`; `executionMode`: `"api"` \| `"assisted"` \| `"automated"`; \}\>

Verifies connection status, explicit automation consent (when `execution_mode = 'automated'`),
and circuit breaker state before any outbound marketplace write.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### connectionId

`string`

## Returns

`Promise`\<\{ `channel`: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md); `environment`: `string`; `executionMode`: `"api"` \| `"assisted"` \| `"automated"`; \}\>
