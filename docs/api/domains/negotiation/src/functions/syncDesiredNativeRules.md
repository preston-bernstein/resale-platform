# Function: syncDesiredNativeRules()

> **syncDesiredNativeRules**(`tx`, `channelListingId`, `desired`): `Promise`\<\{ `needsPush`: `boolean`; `syncStatus`: `string`; \}\>

Upserts desired Level 0 native rules and detects whether an outbound push is needed.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### channelListingId

`string`

### desired

[`DesiredNativeRules`](../interfaces/DesiredNativeRules.md)

## Returns

`Promise`\<\{ `needsPush`: `boolean`; `syncStatus`: `string`; \}\>
