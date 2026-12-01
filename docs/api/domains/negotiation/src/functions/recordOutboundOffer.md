# Function: recordOutboundOffer()

> **recordOutboundOffer**(`tx`, `params`): `Promise`\<`string`\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### channelListingId

`string`

#### currentAskCents

`number`

#### externalOfferId?

`string` \| `null`

#### offeredPriceCents

`number`

#### shippingDiscountCents?

`number`

#### status

`"suggested"` \| `"sent"` \| `"skipped_floor"`

#### ttlHours?

`number`

## Returns

`Promise`\<`string`\>
