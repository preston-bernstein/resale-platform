# Function: resolveChannelBounds()

> **resolveChannelBounds**(`params`): [`ChannelPriceBounds`](../interfaces/ChannelPriceBounds.md)

Derives fee-adjusted channel floor & auto-accept thresholds from canonical
inventory bounds + channel fee profile. Never drops below targetNetFloorCents after fees!

## Parameters

### params

#### canonicalAutoAcceptCents

`number` \| `null`

#### canonicalFloorCents

`number` \| `null`

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### channelAskCents

`number`

#### feeProfile?

[`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md)

#### targetNetFloorCents

`number` \| `null`

## Returns

[`ChannelPriceBounds`](../interfaces/ChannelPriceBounds.md)
