# Function: computeEbayWatcherOffer()

> **computeEbayWatcherOffer**(`tx`, `params`): `Promise`\<[`ProactiveOfferCalculation`](../interfaces/ProactiveOfferCalculation.md)\>

Computes a floor-clamped seller-initiated offer for eBay Sell Negotiation API.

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

#### targetDiscountBps?

`number`

## Returns

`Promise`\<[`ProactiveOfferCalculation`](../interfaces/ProactiveOfferCalculation.md)\>
