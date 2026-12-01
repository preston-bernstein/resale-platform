# Function: verifyActionToken()

> **verifyActionToken**(`secret`, `token`, `nowMs?`): [`VerifiedActionToken`](../interfaces/VerifiedActionToken.md) \| `null`

Verifies signature (constant-time) and expiry of a signed action token, returning `null` on any failure.

## Parameters

### secret

`string` \| `Buffer`\<`ArrayBufferLike`\>

### token

`string`

### nowMs?

`number`

## Returns

[`VerifiedActionToken`](../interfaces/VerifiedActionToken.md) \| `null`
