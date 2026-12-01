# Function: computePoshmarkNextOtl()

> **computePoshmarkNextOtl**(`tx`, `params`): `Promise`\<[`ProactiveOfferCalculation`](../interfaces/ProactiveOfferCalculation.md)\>

Computes the next legal Poshmark Offer-to-Likers (OTL) price (at least 10% below 90-day min, at or above floor).

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### channelFloorCents

`number`

#### channelListingId

`string`

#### currentAskCents

`number`

#### shippingDiscountCents?

`number`

## Returns

`Promise`\<[`ProactiveOfferCalculation`](../interfaces/ProactiveOfferCalculation.md)\>
