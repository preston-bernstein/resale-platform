# domains/listings/src

## Interfaces

### AutomationListingContextRow

#### Properties

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channel\_listing\_id

> **channel\_listing\_id**: `string`

##### channel\_price\_cents

> **channel\_price\_cents**: `number` \| `null`

##### channel\_title

> **channel\_title**: `string` \| `null`

##### description

> **description**: `string` \| `null`

##### execution\_mode

> **execution\_mode**: [`ExecutionMode`](../../shared/src.md#executionmode)

##### external\_listing\_id

> **external\_listing\_id**: `string` \| `null`

##### external\_url

> **external\_url**: `string` \| `null`

##### item\_id

> **item\_id**: `string`

##### item\_status

> **item\_status**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

##### listing\_status

> **listing\_status**: `string`

##### photo\_keys

> **photo\_keys**: `string`[]

##### title

> **title**: `string`

***

### ChannelDraft

#### Properties

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channelPriceCents

> **channelPriceCents**: `number`

##### conditionLabel

> **conditionLabel**: `string`

##### description

> **description**: `string`

##### inventoryHash

> **inventoryHash**: `string`

##### photoKeys

> **photoKeys**: `string`[]

##### title

> **title**: `string`

***

### ChannelFeeProfile

#### Extends

- [`FeeSchedule`](../../shared/src.md#feeschedule)

#### Properties

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### feePercentBps

> **feePercentBps**: `number`

Percentage fee in basis points (e.g., 2000 = 20.00%, 1325 = 13.25%, 0 = fee-free).

###### Inherited from

[`FeeSchedule`](../../shared/src.md#feeschedule).[`feePercentBps`](../../shared/src.md#feepercentbps)

##### fixedFeeCents

> **fixedFeeCents**: `number`

Fixed fee in cents (or flat fee when gross is below `flatFeeBelowCents`).

###### Inherited from

[`FeeSchedule`](../../shared/src.md#feeschedule).[`fixedFeeCents`](../../shared/src.md#fixedfeecents)

##### flatFeeBelowCents?

> `optional` **flatFeeBelowCents?**: `number`

Optional gross-price threshold in cents below which `fixedFeeCents` applies instead of percentage.

###### Inherited from

[`FeeSchedule`](../../shared/src.md#feeschedule).[`flatFeeBelowCents`](../../shared/src.md#flatfeebelowcents)

##### pricingStrategy

> **pricingStrategy**: `"canonical_gross"` \| `"net_parity"`

##### roundingMode

> **roundingMode**: [`RoundingMode`](../../shared/src.md#roundingmode-1)

###### Inherited from

[`FeeSchedule`](../../shared/src.md#feeschedule).[`roundingMode`](../../shared/src.md#roundingmode)

***

### ChannelListingRef

#### Properties

##### id

> **id**: `string`

##### itemId

> **itemId**: `string`

##### status

> **status**: `string`

***

### ClaimedSyncJob

#### Properties

##### attempts

> **attempts**: `number`

##### channel\_listing\_id

> **channel\_listing\_id**: `string`

##### id

> **id**: `number`

##### job\_type

> **job\_type**: [`SyncJobType`](#syncjobtype)

##### max\_attempts

> **max\_attempts**: `number`

##### priority

> **priority**: `number`

##### tenant\_id

> **tenant\_id**: `string`

***

### ExportableInventoryItem

#### Properties

##### acquisition\_cost\_cents

> **acquisition\_cost\_cents**: `number`

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### description

> **description**: `string` \| `null`

##### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

##### id

> **id**: `string`

##### internal\_sku

> **internal\_sku**: `string` \| `null`

##### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

##### location\_code

> **location\_code**: `string` \| `null`

##### photo\_count

> **photo\_count**: `number`

##### status

> **status**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### title

> **title**: `string`

***

### ExternalSaleInput

#### Properties

##### externalOrderRef

> **externalOrderRef**: `string`

##### itemId

> **itemId**: `string`

##### saleDate

> **saleDate**: `string`

ISO-8601 calendar date (`YYYY-MM-DD`).

##### salePriceCents

> **salePriceCents**: `number`

##### winningChannel

> **winningChannel**: [`ChannelId`](../../shared/src.md#channelid)

***

### IngestSaleEmailParams

#### Properties

##### alertLinks?

> `optional` **alertLinks?**: [`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

##### alertSink

> **alertSink**: [`AlertSink`](../../shared/src.md#alertsink)

##### from

> **from**: `string`

##### messageId

> **messageId**: `string`

##### receivedAt?

> `optional` **receivedAt?**: `string`

##### subject

> **subject**: `string`

##### text

> **text**: `string`

***

### IngestSaleEmailResult

#### Properties

##### candidateItemIds?

> `optional` **candidateItemIds?**: `string`[]

##### fanout?

> `optional` **fanout?**: [`SaleFanoutResult`](#salefanoutresult)

##### matchedItemId?

> `optional` **matchedItemId?**: `string`

##### parsed

> **parsed**: [`ParsedSaleNotification`](#parsedsalenotification) \| `null`

##### status

> **status**: `"conflict_double_sale"` \| `"sold_and_fanned_out"` \| `"ignored_already_same_channel"` \| `"ignored_not_sale"` \| `"unmatched"` \| `"ambiguous"`

***

### ListingsDashboardCounts

#### Properties

##### openConflicts

> **openConflicts**: `number`

##### openManualTasks

> **openManualTasks**: `number`

##### pendingSyncJobs

> **pendingSyncJobs**: `number`

##### urgentDelistTasks

> **urgentDelistTasks**: `number`

***

### ManualTaskListRow

#### Properties

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channel\_listing\_id

> **channel\_listing\_id**: `string`

##### created\_at

> **created\_at**: `string`

##### external\_url

> **external\_url**: `string` \| `null`

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### item\_title

> **item\_title**: `string`

##### payload\_snapshot

> **payload\_snapshot**: `Record`\<`string`, `unknown`\>

##### status

> **status**: `"open"` \| `"completed"` \| `"dismissed"`

##### submitted\_external\_url

> **submitted\_external\_url**: `string` \| `null`

##### task\_type

> **task\_type**: [`ManualTaskType`](#manualtasktype)

##### urgency

> **urgency**: `"low"` \| `"urgent"` \| `"normal"`

***

### ParsedSaleNotification

#### Properties

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### externalOrderRef

> **externalOrderRef**: `string` \| `null`

##### itemTitleHint

> **itemTitleHint**: `string`

##### saleDate

> **saleDate**: `string`

##### salePriceCents

> **salePriceCents**: `number` \| `null`

***

### ReconcileActionResult

#### Properties

##### action

> **action**: `"in_sync"` \| `"healed_remote_sale"` \| `"marked_delisted"` \| `"enqueued_price_fix"` \| `"enqueued_delist"`

***

### SaleConflictRow

#### Properties

##### conflicting\_channel

> **conflicting\_channel**: [`ChannelId`](../../shared/src.md#channelid)

##### conflicting\_order\_ref

> **conflicting\_order\_ref**: `string` \| `null`

##### created\_at

> **created\_at**: `string`

##### details

> **details**: `Record`\<`string`, `unknown`\>

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### item\_title

> **item\_title**: `string`

##### resolved\_at

> **resolved\_at**: `string` \| `null`

##### winning\_channel

> **winning\_channel**: [`ChannelId`](../../shared/src.md#channelid)

***

### SaleFanoutResult

#### Properties

##### alertDeliveryError?

> `optional` **alertDeliveryError?**: `string`

##### apiDelistQueued

> **apiDelistQueued**: `number`

##### assistedDelistTasks

> **assistedDelistTasks**: `number`

##### outcome

> **outcome**: `"conflict_double_sale"` \| `"sold_and_fanned_out"` \| `"ignored_already_same_channel"`

***

### SaleNotificationEmailInput

#### Properties

##### from

> **from**: `string`

##### receivedAt?

> `optional` **receivedAt?**: `string`

##### subject

> **subject**: `string`

##### text

> **text**: `string`

***

### TranslateChannelInput

#### Properties

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### details

> **details**: [`SatelliteDetails`](../inventory/src.md#satellitedetails)

##### feeProfile?

> `optional` **feeProfile?**: [`ChannelFeeProfile`](#channelfeeprofile)

##### item

> **item**: [`CanonicalItem`](../inventory/src.md#canonicalitem)

##### photos

> **photos**: readonly [`ItemPhoto`](../inventory/src.md#itemphoto)[]

##### titleOverride?

> `optional` **titleOverride?**: `string` \| `null`

## Type Aliases

### ChannelListingStatus

> **ChannelListingStatus** = `"draft"` \| `"queued"` \| `"active"` \| `"stale"` \| `"paused"` \| `"delist_pending"` \| `"delisted"` \| `"sold_here"` \| `"error"`

***

### CsvExportFormat

> **CsvExportFormat** = `"generic"` \| `"poshmark"` \| `"fb_commerce"`

***

### ManualTaskType

> **ManualTaskType** = `"publish"` \| `"update_price"` \| `"update_details"` \| `"pause"` \| `"delist"` \| `"relist_reminder"`

***

### SyncJobExecutor

> **SyncJobExecutor** = (`params`) => `Promise`\<`void`\>

#### Parameters

##### params

###### channelListingId

`string`

###### jobId

`number`

###### jobType

[`SyncJobType`](#syncjobtype)

###### tx

[`DbClient`](../../shared/src.md#dbclient)

#### Returns

`Promise`\<`void`\>

***

### SyncJobStatus

> **SyncJobStatus** = `"pending"` \| `"running"` \| `"completed"` \| `"awaiting_manual"` \| `"dead_letter"`

***

### SyncJobType

> **SyncJobType** = `"publish"` \| `"reconcile"` \| `"pause"` \| `"resume"` \| `"delist"`

## Variables

### DEFAULT\_FEE\_PROFILES

> `const` **DEFAULT\_FEE\_PROFILES**: `Readonly`\<`Record`\<[`ChannelId`](../../shared/src.md#channelid), [`ChannelFeeProfile`](#channelfeeprofile)\>\>

***

### isCategoryEligible

> `const` **isCategoryEligible**: (`channel`, `category`) => `boolean` = `isCategoryEligibleForChannel`

#### Parameters

##### channel

[`ChannelId`](../../shared/src.md#channelid)

##### category

[`ItemCategory`](../../shared/src.md#itemcategory)

#### Returns

`boolean`

## Functions

### claimNextSyncJob()

> **claimNextSyncJob**(`tx`, `leaseSeconds?`): `Promise`\<[`ClaimedSyncJob`](#claimedsyncjob) \| `null`\>

Claims the highest-priority runnable job using `FOR UPDATE SKIP LOCKED` +
per-listing serialization (`SAVEPOINT`-guarded `23505` retry) as `resale_worker_dispatcher`.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### leaseSeconds?

`number` = `DEFAULT_LEASE_SECONDS`

#### Returns

`Promise`\<[`ClaimedSyncJob`](#claimedsyncjob) \| `null`\>

***

### completeAndReconcileManualTask()

> **completeAndReconcileManualTask**(`tx`, `taskId`, `submittedExternalUrl?`): `Promise`\<\{ `alreadyCompleted`: `boolean`; `newListingStatus?`: `string`; `reconciled`: `boolean`; `taskId`: `string`; \}\>

Atomically marks an open manual task completed (from the PWA or a signed ntfy 1-tap action)
and immediately reconciles the parent `channel_listings` row in the same transaction.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### taskId

`string`

##### submittedExternalUrl?

`string` \| `null`

#### Returns

`Promise`\<\{ `alreadyCompleted`: `boolean`; `newListingStatus?`: `string`; `reconciled`: `boolean`; `taskId`: `string`; \}\>

***

### completeSyncJob()

> **completeSyncJob**(`tx`, `jobId`, `finalStatus?`): `Promise`\<`boolean`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### jobId

`number`

##### finalStatus?

`"completed"` \| `"awaiting_manual"` = `'completed'`

#### Returns

`Promise`\<`boolean`\>

***

### computeChannelAskPriceCents()

> **computeChannelAskPriceCents**(`item`, `profile`): [`Result`](../../shared/src.md#result)\<`number`, [`PreconditionError`](../../shared/src.md#preconditionerror)\>

#### Parameters

##### item

`Pick`\<[`CanonicalItem`](../inventory/src.md#canonicalitem), `"listing_price_cents"` \| `"target_net_floor_cents"`\>

##### profile

[`ChannelFeeProfile`](#channelfeeprofile)

#### Returns

[`Result`](../../shared/src.md#result)\<`number`, [`PreconditionError`](../../shared/src.md#preconditionerror)\>

***

### crossListItem()

> **crossListItem**(`tx`, `params`): `Promise`\<\{ `createdManualTasks`: `string`[]; `queuedApiJobs`: `number`; \}\>

Cross-lists an item onto the requested channels: queues Tier-1 API `sync_jobs`
and creates Tier-2 assisted `manual_tasks` with ready-to-paste Copy Kits.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### alertLinks?

[`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

###### alertSink?

[`AlertSink`](../../shared/src.md#alertsink)

###### channels

readonly [`ChannelId`](../../shared/src.md#channelid)[]

###### executionModes?

`Partial`\<`Record`\<[`ChannelId`](../../shared/src.md#channelid), [`ExecutionMode`](../../shared/src.md#executionmode)\>\>

###### itemId

`string`

#### Returns

`Promise`\<\{ `createdManualTasks`: `string`[]; `queuedApiJobs`: `number`; \}\>

***

### deferAutomationListing()

> **deferAutomationListing**(`tx`, `params`): `Promise`\<`void`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelListingId

`string`

###### reason

`string`

#### Returns

`Promise`\<`void`\>

***

### enqueueOutboxSyncForItem()

> **enqueueOutboxSyncForItem**(`tx`, `params`): `Promise`\<`number`\>

Reacts to an `inventory.outbox_events` change (from NocoDB or PWA) by marking active
channel listings stale and enqueueing reconcile sync jobs / manual tasks automatically.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### eventId

`number`

###### eventType

`string`

###### itemId

`string`

#### Returns

`Promise`\<`number`\>

***

### enqueueSyncJob()

> **enqueueSyncJob**(`tx`, `params`): `Promise`\<\{ `id?`: `number`; `inserted`: `boolean`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelListingId

`string`

###### idempotencyKey

`string`

###### jobType

[`SyncJobType`](#syncjobtype)

###### priority?

`number`

###### runAfter?

`Date`

#### Returns

`Promise`\<\{ `id?`: `number`; `inserted`: `boolean`; \}\>

***

### exportInventoryCsv()

> **exportInventoryCsv**(`tx`, `options`): `Promise`\<\{ `csv`: `string`; `filename`: `string`; `rowCount`: `number`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### options

###### format

[`CsvExportFormat`](#csvexportformat)

###### status?

[`ItemStatus`](../../shared/src.md#itemstatus) \| `"all"`

#### Returns

`Promise`\<\{ `csv`: `string`; `filename`: `string`; `rowCount`: `number`; \}\>

***

### failOrRescheduleSyncJob()

> **failOrRescheduleSyncJob**(`tx`, `jobId`, `rawError`, `options?`): `Promise`\<`"pending"` \| `"dead_letter"`\>

Reschedules a failed job with exponential backoff, or moves to `dead_letter`
if non-retryable or max attempts reached.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### jobId

`number`

##### rawError

`string`

##### options?

###### cooldownUntil?

`Date`

###### retryable?

`boolean`

#### Returns

`Promise`\<`"pending"` \| `"dead_letter"`\>

***

### findChannelListingByExternalId()

> **findChannelListingByExternalId**(`tx`, `channel`, `externalListingId`): `Promise`\<[`ChannelListingRef`](#channellistingref) \| `null`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### channel

`string`

##### externalListingId

`string`

#### Returns

`Promise`\<[`ChannelListingRef`](#channellistingref) \| `null`\>

***

### getListingsDashboardCounts()

> **getListingsDashboardCounts**(`tx`): `Promise`\<[`ListingsDashboardCounts`](#listingsdashboardcounts)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

#### Returns

`Promise`\<[`ListingsDashboardCounts`](#listingsdashboardcounts)\>

***

### getManualTaskDetail()

> **getManualTaskDetail**(`tx`, `taskId`): `Promise`\<[`ManualTaskListRow`](#manualtasklistrow)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### taskId

`string`

#### Returns

`Promise`\<[`ManualTaskListRow`](#manualtasklistrow)\>

***

### getSyncJobExecutionContext()

> **getSyncJobExecutionContext**(`tx`, `channelListingId`, `jobId`): `Promise`\<\{ `channel`: `"ebay"` \| `"reverb"` \| `"discogs"` \| `"etsy"` \| `"poshmark"` \| `"mercari"` \| `"depop"` \| `"grailed"` \| `"swappa"` \| `"vinted"` \| `"fb_marketplace"` \| `"offerup"` \| `"craigslist"` \| `"local_cash"` \| `"other"`; `execution_mode`: `"api"` \| `"assisted"` \| `"automated"`; `job_type`: `"publish"` \| `"pause"` \| `"delist"` \| `"reconcile"` \| `"resume"`; \} \| `null`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### channelListingId

`string`

##### jobId

`number`

#### Returns

`Promise`\<\{ `channel`: `"ebay"` \| `"reverb"` \| `"discogs"` \| `"etsy"` \| `"poshmark"` \| `"mercari"` \| `"depop"` \| `"grailed"` \| `"swappa"` \| `"vinted"` \| `"fb_marketplace"` \| `"offerup"` \| `"craigslist"` \| `"local_cash"` \| `"other"`; `execution_mode`: `"api"` \| `"assisted"` \| `"automated"`; `job_type`: `"publish"` \| `"pause"` \| `"delist"` \| `"reconcile"` \| `"resume"`; \} \| `null`\>

***

### ingestSaleNotificationEmail()

> **ingestSaleNotificationEmail**(`tx`, `params`): `Promise`\<[`IngestSaleEmailResult`](#ingestsaleemailresult)\>

Ingests a user-owned marketplace sale notification email, resolves an unambiguous active item,
and triggers the atomic 1-of-1 sale + cross-channel delist fan-out engine.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

[`IngestSaleEmailParams`](#ingestsaleemailparams)

#### Returns

`Promise`\<[`IngestSaleEmailResult`](#ingestsaleemailresult)\>

***

### listManualTasks()

> **listManualTasks**(`tx`, `status?`, `limit?`): `Promise`\<[`ManualTaskListRow`](#manualtasklistrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### status?

`"all"` \| `"open"` \| `"completed"` = `'open'`

##### limit?

`number` = `DEFAULT_TASK_LIMIT`

#### Returns

`Promise`\<[`ManualTaskListRow`](#manualtasklistrow)[]\>

***

### listSaleConflicts()

> **listSaleConflicts**(`tx`, `onlyOpen?`): `Promise`\<[`SaleConflictRow`](#saleconflictrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### onlyOpen?

`boolean` = `true`

#### Returns

`Promise`\<[`SaleConflictRow`](#saleconflictrow)[]\>

***

### listUnreconciledCompletedManualTasks()

> **listUnreconciledCompletedManualTasks**(`tx`, `limit?`): `Promise`\<`object`[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### limit?

`number` = `DEFAULT_MANUAL_TASK_LIMIT`

#### Returns

`Promise`\<`object`[]\>

***

### loadAutomationListingContext()

> **loadAutomationListingContext**(`tx`, `channelListingId`): `Promise`\<[`AutomationListingContextRow`](#automationlistingcontextrow) \| `null`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### channelListingId

`string`

#### Returns

`Promise`\<[`AutomationListingContextRow`](#automationlistingcontextrow) \| `null`\>

***

### mapConditionForChannel()

> **mapConditionForChannel**(`_category`, `rawCondition`, `channel`): `string`

#### Parameters

##### \_category

[`ItemCategory`](../../shared/src.md#itemcategory)

##### rawCondition

`string`

##### channel

[`ChannelId`](../../shared/src.md#channelid)

#### Returns

`string`

***

### neutralizeCsvCell()

> **neutralizeCsvCell**(`value`): `string`

#### Parameters

##### value

`string` \| `number` \| `null` \| `undefined`

#### Returns

`string`

***

### parseSaleNotificationEmail()

> **parseSaleNotificationEmail**(`input`, `now`): [`ParsedSaleNotification`](#parsedsalenotification) \| `null`

Pure deterministic parser for user-owned marketplace sale notification emails.
Returns `null` for non-sale messages or unrecognized/spoofed sender domains.

#### Parameters

##### input

[`SaleNotificationEmailInput`](#salenotificationemailinput)

##### now

`Date`

#### Returns

[`ParsedSaleNotification`](#parsedsalenotification) \| `null`

***

### processClaimedSyncJob()

> **processClaimedSyncJob**(`tx`, `jobId`, `channelListingId`, `executor?`): `Promise`\<`"dead_letter"` \| `"completed"` \| `"awaiting_manual"`\>

Processes a claimed sync job inside a tenant-pinned transaction: marks `assisted`
listings `awaiting_manual`, fails orphaned jobs non-retryably, or executes/completes API jobs.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### jobId

`number`

##### channelListingId

`string`

##### executor?

[`SyncJobExecutor`](#syncjobexecutor)

#### Returns

`Promise`\<`"dead_letter"` \| `"completed"` \| `"awaiting_manual"`\>

***

### reapExpiredLeases()

> **reapExpiredLeases**(`tx`): `Promise`\<`number`\>

Reaps crashed `running` jobs whose `locked_until` visibility lease has expired
using ordered `FOR UPDATE SKIP LOCKED` to avoid lock contention/deadlocks across workers.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

#### Returns

`Promise`\<`number`\>

***

### reconcileCompletedManualTask()

> **reconcileCompletedManualTask**(`tx`, `taskId`): `Promise`\<\{ `newListingStatus?`: `string`; `reconciled`: `boolean`; \}\>

Reconciles a completed `listings.manual_tasks` row into `listings.channel_listings`
and stamps `reconciled_at = now()` atomically, guarding against stale tasks and invalid URLs.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### taskId

`string`

#### Returns

`Promise`\<\{ `newListingStatus?`: `string`; `reconciled`: `boolean`; \}\>

***

### reconcileListingAgainstRemote()

> **reconcileListingAgainstRemote**(`tx`, `params`, `alertSink`): `Promise`\<[`ReconcileActionResult`](#reconcileactionresult)\>

Level-Triggered Anti-Entropy Reconciler:
Compares desired local state against `actualRemoteState` returned by `ListingPort.getRemoteState()`.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channel

[`ChannelId`](../../shared/src.md#channelid)

###### channelListingId

`string`

###### desiredPriceCents

`number` \| `null`

###### itemId

`string`

###### localItemStatus

[`ItemStatus`](../../shared/src.md#itemstatus)

###### localListingStatus

[`ChannelListingStatus`](#channellistingstatus)

###### remote

[`RemoteListingState`](../../shared/src.md#remotelistingstate)

##### alertSink

[`AlertSink`](../../shared/src.md#alertsink)

#### Returns

`Promise`\<[`ReconcileActionResult`](#reconcileactionresult)\>

***

### recordAutomationMutation()

> **recordAutomationMutation**(`tx`, `params`): `Promise`\<`void`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelListingId

`string`

###### jobType

`"pause"` \| `"delist"` \| `"reconcile"` \| `"resume"`

#### Returns

`Promise`\<`void`\>

***

### recordAutomationPublish()

> **recordAutomationPublish**(`tx`, `params`): `Promise`\<`void`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelListingId

`string`

###### externalListingId

`string`

###### externalUrl

`string` \| `null`

###### priceCents

`number`

###### title

`string`

#### Returns

`Promise`\<`void`\>

***

### recordExternalSaleAndFanout()

> **recordExternalSaleAndFanout**(`tx`, `input`, `alertSink`, `alertLinks?`): `Promise`\<[`SaleFanoutResult`](#salefanoutresult)\>

1-of-1 Anti-Double-Sell Engine:
Atomically locks `inventory.items` to `Sold`, detects cross-channel collisions,
queues priority-1 API delists, and fires urgent ntfy + manual_tasks for assisted channels.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### input

[`ExternalSaleInput`](#externalsaleinput)

##### alertSink

[`AlertSink`](../../shared/src.md#alertsink)

##### alertLinks?

[`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

#### Returns

`Promise`\<[`SaleFanoutResult`](#salefanoutresult)\>

***

### renderInventoryCsv()

> **renderInventoryCsv**(`items`, `format`): `object`

Renders tenant inventory into a sanitized CSV pack with OWASP formula neutralization.

#### Parameters

##### items

readonly [`ExportableInventoryItem`](#exportableinventoryitem)[]

##### format

[`CsvExportFormat`](#csvexportformat)

#### Returns

`object`

##### csv

> **csv**: `string`

##### filename

> **filename**: `string`

##### rowCount

> **rowCount**: `number`

***

### resolveSaleConflict()

> **resolveSaleConflict**(`tx`, `conflictId`, `resolutionNote`): `Promise`\<\{ `conflictId`: `string`; `resolved`: `true`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### conflictId

`string`

##### resolutionNote

`string`

#### Returns

`Promise`\<\{ `conflictId`: `string`; `resolved`: `true`; \}\>

***

### translateForChannel()

> **translateForChannel**(`params`): [`Result`](../../shared/src.md#result)\<[`ChannelDraft`](#channeldraft), [`ValidationError`](../../shared/src.md#validationerror) \| [`PreconditionError`](../../shared/src.md#preconditionerror)\>

Pure deterministic translation from canonical inventory item + satellite details
into a channel-ready listing draft. Explicitly excludes private `item.notes`.

#### Parameters

##### params

[`TranslateChannelInput`](#translatechannelinput)

#### Returns

[`Result`](../../shared/src.md#result)\<[`ChannelDraft`](#channeldraft), [`ValidationError`](../../shared/src.md#validationerror) \| [`PreconditionError`](../../shared/src.md#preconditionerror)\>

***

### truncateOnWordBoundary()

> **truncateOnWordBoundary**(`text`, `maxLen`): `string`

#### Parameters

##### text

`string`

##### maxLen

`number`

#### Returns

`string`

## References

### ExecutionMode

Re-exports [ExecutionMode](../../shared/src.md#executionmode)

***

### RemoteListingState

Re-exports [RemoteListingState](../../shared/src.md#remotelistingstate)
