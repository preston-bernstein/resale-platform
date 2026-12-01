# Function: signActionToken()

> **signActionToken**(`secret`, `input`): `string`

Signs a compact, short-lived, purpose-scoped HMAC-SHA256 action token (`v1.<payload>.<sig>`).

## Parameters

### secret

`string` \| `Buffer`\<`ArrayBufferLike`\>

### input

[`SignActionTokenInput`](../interfaces/SignActionTokenInput.md)

## Returns

`string`
