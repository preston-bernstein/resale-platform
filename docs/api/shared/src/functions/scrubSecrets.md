# Function: scrubSecrets()

> **scrubSecrets**(`input`, `maxLength?`): `string`

Strips generic OAuth/HTTP secrets plus marketplace-specific tokens (eBay `v^1.1#`, Etsy `key:secret`)
before persisting raw provider errors to PostgreSQL (`last_error`) or logs.

## Parameters

### input

`string`

### maxLength?

`number` = `DEFAULT_SCRUB_MAX_LENGTH`

## Returns

`string`
