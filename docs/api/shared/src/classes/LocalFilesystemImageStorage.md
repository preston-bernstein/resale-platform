# Class: LocalFilesystemImageStorage

Path-traversal-safe local filesystem image storage enforcing EXIF/GPS stripping on write.

## Implements

- [`ImageStoragePort`](../interfaces/ImageStoragePort.md)

## Constructors

### Constructor

> **new LocalFilesystemImageStorage**(`rootDir`): `LocalFilesystemImageStorage`

#### Parameters

##### rootDir

`string`

#### Returns

`LocalFilesystemImageStorage`

## Methods

### delete()

> **delete**(`storageKey`): `Promise`\<`void`\>

#### Parameters

##### storageKey

`string`

#### Returns

`Promise`\<`void`\>

#### Implementation of

[`ImageStoragePort`](../interfaces/ImageStoragePort.md).[`delete`](../interfaces/ImageStoragePort.md#delete)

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

#### Implementation of

[`ImageStoragePort`](../interfaces/ImageStoragePort.md).[`put`](../interfaces/ImageStoragePort.md#put)
