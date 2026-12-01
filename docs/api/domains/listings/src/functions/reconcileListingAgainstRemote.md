# Function: reconcileListingAgainstRemote()

> **reconcileListingAgainstRemote**(`tx`, `params`, `alertSink`): `Promise`\<[`ReconcileActionResult`](../interfaces/ReconcileActionResult.md)\>

Level-Triggered Anti-Entropy Reconciler (Feature Spec 03):
Compares desired local state against `actualRemoteState` returned by `ListingPort.getRemoteState()`.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### channelListingId

`string`

#### desiredPriceCents

`number` \| `null`

#### itemId

`string`

#### localItemStatus

[`ItemStatus`](../../../../shared/src/type-aliases/ItemStatus.md)

#### localListingStatus

[`ChannelListingStatus`](../type-aliases/ChannelListingStatus.md)

#### remote

[`RemoteListingState`](../../../../shared/src/interfaces/RemoteListingState.md)

### alertSink

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

## Returns

`Promise`\<[`ReconcileActionResult`](../interfaces/ReconcileActionResult.md)\>
