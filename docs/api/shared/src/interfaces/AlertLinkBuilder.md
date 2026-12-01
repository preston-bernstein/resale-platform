# Interface: AlertLinkBuilder

## Properties

### channelUrl?

> `optional` **channelUrl?**: (`channel`) => `string`

#### Parameters

##### channel

`string`

#### Returns

`string`

***

### completeTaskAction?

> `optional` **completeTaskAction?**: (`taskId`, `label`) => [`NtfyAction`](NtfyAction.md)

#### Parameters

##### taskId

`string`

##### label

`string`

#### Returns

[`NtfyAction`](NtfyAction.md)

***

### conflictUrl?

> `optional` **conflictUrl?**: (`conflictId`) => `string`

#### Parameters

##### conflictId

`string`

#### Returns

`string`

***

### itemOffersUrl?

> `optional` **itemOffersUrl?**: (`itemId`) => `string`

#### Parameters

##### itemId

`string`

#### Returns

`string`

***

### offerUrl?

> `optional` **offerUrl?**: (`threadId`) => `string`

#### Parameters

##### threadId

`string`

#### Returns

`string`

***

### releaseReservationAction?

> `optional` **releaseReservationAction?**: (`reservationId`, `label`) => [`NtfyAction`](NtfyAction.md)

#### Parameters

##### reservationId

`string`

##### label

`string`

#### Returns

[`NtfyAction`](NtfyAction.md)

***

### reservationUrl?

> `optional` **reservationUrl?**: (`reservationId`) => `string`

#### Parameters

##### reservationId

`string`

#### Returns

`string`

***

### taskUrl?

> `optional` **taskUrl?**: (`taskId`) => `string`

#### Parameters

##### taskId

`string`

#### Returns

`string`
