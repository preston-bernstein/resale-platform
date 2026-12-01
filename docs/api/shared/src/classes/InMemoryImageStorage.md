# Class: InMemoryImageStorage

In-memory `ImageStoragePort` enforcing the exact same Sharp EXIF/GPS stripping contract.

## Implements

- [`ImageStoragePort`](../interfaces/ImageStoragePort.md)

## Constructors

### Constructor

> **new InMemoryImageStorage**(): `InMemoryImageStorage`

#### Returns

`InMemoryImageStorage`

## Properties

### objects

> `readonly` **objects**: `Map`\<`string`, \{ `data`: `Buffer`; `mimeType`: [`SupportedImageMime`](../type-aliases/SupportedImageMime.md); \}\>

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
