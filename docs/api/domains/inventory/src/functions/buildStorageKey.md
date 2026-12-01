# Function: buildStorageKey()

> **buildStorageKey**(`tenantId`, `itemId`, `photoId`, `mimeType`): `string`

Canonical tenant-partitioned inventory photo key (`<tenantId>/<itemId>/<photoId>.<ext>`).

## Parameters

### tenantId

`string`

### itemId

`string`

### photoId

`string`

### mimeType

[`SupportedImageMime`](../../../../shared/src/type-aliases/SupportedImageMime.md)

## Returns

`string`
