# Function: createPhonePairingToken()

> **createPhonePairingToken**(`tx`, `itemId`, `ttlMinutes?`): `Promise`\<\{ `expiresAt`: `Date`; `rawToken`: `string`; `tokenId`: `string`; \}\>

Generates an ephemeral 15-minute phone photo handoff pairing token.
Only the SHA-256 hash is stored in PostgreSQL; raw token is returned once for QR rendering.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### itemId

`string`

### ttlMinutes?

`number` = `DEFAULT_PAIRING_TTL_MINUTES`

## Returns

`Promise`\<\{ `expiresAt`: `Date`; `rawToken`: `string`; `tokenId`: `string`; \}\>
