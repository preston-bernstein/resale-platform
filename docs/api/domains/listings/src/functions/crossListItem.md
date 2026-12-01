# Function: crossListItem()

> **crossListItem**(`tx`, `params`): `Promise`\<\{ `createdManualTasks`: `string`[]; `queuedApiJobs`: `number`; \}\>

Cross-lists an item onto the requested channels: queues Tier-1 API `sync_jobs`
and creates Tier-2 assisted `manual_tasks` with ready-to-paste Copy Kits.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### alertLinks?

[`AlertLinkBuilder`](../../../../shared/src/interfaces/AlertLinkBuilder.md)

#### alertSink?

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

#### channels

readonly [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)[]

#### itemId

`string`

## Returns

`Promise`\<\{ `createdManualTasks`: `string`[]; `queuedApiJobs`: `number`; \}\>
