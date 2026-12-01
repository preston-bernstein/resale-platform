# Class: Singleflight\<T\>

Generic in-process request coalescer (inspired by Go's `x/sync/singleflight`).
Ensures concurrent callers requesting the same `key` share a single in-flight
async execution (e.g., OAuth token refreshes, eBay public key fetches).

## Type Parameters

### T

`T` = `unknown`

## Constructors

### Constructor

> **new Singleflight**\<`T`\>(): `Singleflight`\<`T`\>

#### Returns

`Singleflight`\<`T`\>

## Accessors

### activeCount

#### Get Signature

> **get** **activeCount**(): `number`

##### Returns

`number`

## Methods

### run()

> **run**(`key`, `fn`): `Promise`\<`T`\>

#### Parameters

##### key

`string`

##### fn

() => `Promise`\<`T`\>

#### Returns

`Promise`\<`T`\>
