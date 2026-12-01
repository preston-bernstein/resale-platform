# Interface: OfferApiPort

## Methods

### acceptOffer()

> **acceptOffer**(`accessToken`, `externalOfferId`): `Promise`\<`void`\>

#### Parameters

##### accessToken

`string`

##### externalOfferId

`string`

#### Returns

`Promise`\<`void`\>

***

### counterOffer()?

> `optional` **counterOffer**(`accessToken`, `externalOfferId`, `counterCents`): `Promise`\<`void`\>

#### Parameters

##### accessToken

`string`

##### externalOfferId

`string`

##### counterCents

`number`

#### Returns

`Promise`\<`void`\>

***

### declineOffer()

> **declineOffer**(`accessToken`, `externalOfferId`): `Promise`\<`void`\>

#### Parameters

##### accessToken

`string`

##### externalOfferId

`string`

#### Returns

`Promise`\<`void`\>

***

### listOpenOffers()

> **listOpenOffers**(`accessToken`): `Promise`\<[`NormalizedInboundOffer`](NormalizedInboundOffer.md)[]\>

#### Parameters

##### accessToken

`string`

#### Returns

`Promise`\<[`NormalizedInboundOffer`](NormalizedInboundOffer.md)[]\>

***

### sendProactiveOffer()?

> `optional` **sendProactiveOffer**(`accessToken`, `externalListingId`, `offerPriceCents`): `Promise`\<\{ `externalOfferId`: `string`; \}\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

##### offerPriceCents

`number`

#### Returns

`Promise`\<\{ `externalOfferId`: `string`; \}\>
