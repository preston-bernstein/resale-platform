# Class: S3ImageStorage

S3-compatible image storage (MinIO, Garage, R2, AWS S3) enforcing EXIF/GPS stripping on write.

## Implements

- [`ImageStoragePort`](../interfaces/ImageStoragePort.md)

## Constructors

### Constructor

> **new S3ImageStorage**(`options`): `S3ImageStorage`

#### Parameters

##### options

###### bucket

`string`

###### client?

`S3Client`

###### credentials?

\{ `accessKeyId`: `string`; `secretAccessKey`: `string`; \}

###### credentials.accessKeyId

`string`

###### credentials.secretAccessKey

`string`

###### endpoint?

`string`

###### forcePathStyle?

`boolean`

###### region?

`string`

#### Returns

`S3ImageStorage`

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

### get()

> **get**(`storageKey`): `Promise`\<`Buffer`\<`ArrayBufferLike`\> \| `null`\>

#### Parameters

##### storageKey

`string`

#### Returns

`Promise`\<`Buffer`\<`ArrayBufferLike`\> \| `null`\>

#### Implementation of

[`ImageStoragePort`](../interfaces/ImageStoragePort.md).[`get`](../interfaces/ImageStoragePort.md#get)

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
