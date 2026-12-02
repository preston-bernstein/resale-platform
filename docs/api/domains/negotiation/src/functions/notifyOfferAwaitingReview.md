# Function: notifyOfferAwaitingReview()

> **notifyOfferAwaitingReview**(`alertSink`, `params`, `alertLinks?`): `Promise`\<`string` \| `undefined`\>

## Parameters

### alertSink

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md) \| `undefined`

### params

#### buyerOfferCents

`number`

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### estimatedNetCents

`number`

#### itemTitle

`string`

#### threadId

`string`

### alertLinks?

[`AlertLinkBuilder`](../../../../shared/src/interfaces/AlertLinkBuilder.md)

## Returns

`Promise`\<`string` \| `undefined`\>
