# Function: deriveActionTokenSecret()

> **deriveActionTokenSecret**(`masterKey`, `info?`): `Buffer`

Derives an isolated 256-bit action-token HMAC subkey from a master KEK via HKDF-SHA256.

## Parameters

### masterKey

`Buffer`

### info?

`string` = `DEFAULT_HKDF_INFO`

## Returns

`Buffer`
