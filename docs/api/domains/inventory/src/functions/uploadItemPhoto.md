# Function: uploadItemPhoto()

> **uploadItemPhoto**(`tx`, `storage`, `params`): `Promise`\<[`ItemPhotoRow`](../interfaces/ItemPhotoRow.md)\>

Strips EXIF/GPS metadata server-side via Sharp, stores the sanitized image in `storage`,
and records metadata in `inventory.item_photos` under tenant RLS.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### storage

[`ImageStoragePort`](../../../../shared/src/interfaces/ImageStoragePort.md)

### params

#### altTag?

`string` \| `null`

#### itemId

`string`

#### rawBytes

`Buffer`

#### tenantId

`string`

## Returns

`Promise`\<[`ItemPhotoRow`](../interfaces/ItemPhotoRow.md)\>
