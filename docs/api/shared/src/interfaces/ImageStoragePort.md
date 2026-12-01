# Interface: ImageStoragePort

## Methods

### delete()

> **delete**(`storageKey`): `Promise`\<`void`\>

#### Parameters

##### storageKey

`string`

#### Returns

`Promise`\<`void`\>

***

### put()

> **put**(`storageKey`, `data`, `mimeType`): `Promise`\<\{ `sizeBytes`: `number`; \}\>

#### Parameters

##### storageKey

`string`

##### data

`Buffer`

##### mimeType

[`SupportedImageMime`](../type-aliases/SupportedImageMime.md)

#### Returns

`Promise`\<\{ `sizeBytes`: `number`; \}\>
