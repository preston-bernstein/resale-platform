# domains/negotiation/src

## Interfaces

### AcquireReservationInput

#### Properties

##### agreedPriceCents

> **agreedPriceCents**: `number`

##### buyerLabel?

> `optional` **buyerLabel?**: `string` \| `null`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### expiresAt

> **expiresAt**: `Date`

##### itemId

> **itemId**: `string`

##### kind

> **kind**: [`ReservationKind`](#reservationkind)

##### threadId?

> `optional` **threadId?**: `string` \| `null`

***

### AssistedCardInput

#### Properties

##### acquisitionCostCents

> **acquisitionCostCents**: `number`

##### bounds

> **bounds**: [`ChannelPriceBounds`](#channelpricebounds)

##### buyerMessage?

> `optional` **buyerMessage?**: `string` \| `null`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### feeProfile?

> `optional` **feeProfile?**: [`FeeSchedule`](../../shared/src.md#feeschedule)

##### offerGrossCents

> **offerGrossCents**: `number`

##### policy

> **policy**: [`NegotiationPolicy`](#negotiationpolicy)

***

### AssistedDecisionCard

#### Properties

##### bindingMode

> **bindingMode**: [`BindingMode`](../../shared/src.md#bindingmode-1)

##### cannedLocalReply?

> `optional` **cannedLocalReply?**: `string`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channelFeeCents

> **channelFeeCents**: `number`

##### estimatedNetCents

> **estimatedNetCents**: `number`

##### estimatedProfitCents

> **estimatedProfitCents**: `number`

##### nonBindingWarning

> **nonBindingWarning**: `boolean`

##### offerGrossCents

> **offerGrossCents**: `number`

##### rationale

> **rationale**: `string`

##### recommendedAction

> **recommendedAction**: `"ACCEPT"` \| `"COUNTER"` \| `"DECLINE"` \| `"REVIEW"`

##### suggestedCounterCents?

> `optional` **suggestedCounterCents?**: `number`

***

### ChannelNegotiationProfile

#### Properties

##### bindingMode

> **bindingMode**: [`BindingMode`](../../shared/src.md#bindingmode-1)

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### level

> **level**: [`NegotiationLevel`](../../shared/src.md#negotiationlevel-1)

##### supportsCounter

> **supportsCounter**: `boolean`

***

### ChannelPriceBounds

#### Properties

##### askCents

> **askCents**: `number`

##### autoAcceptCents

> **autoAcceptCents**: `number` \| `null`

##### floorCents

> **floorCents**: `number`

***

### DesiredNativeRules

#### Properties

##### autoAcceptCents

> **autoAcceptCents**: `number` \| `null`

##### autoDeclineCents

> **autoDeclineCents**: `number` \| `null`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### maxDiscountPct

> **maxDiscountPct**: `number` \| `null`

##### offersEnabled

> **offersEnabled**: `boolean`

##### supportMode

> **supportMode**: `"api_push"` \| `"assisted_hint"` \| `"unsupported"`

***

### EvaluateOfferInput

#### Properties

##### bounds

> **bounds**: [`ChannelPriceBounds`](#channelpricebounds)

##### buyerMessage?

> `optional` **buyerMessage?**: `string` \| `null`

##### buyerOfferCents

> **buyerOfferCents**: `number`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### feeProfile?

> `optional` **feeProfile?**: [`FeeSchedule`](../../shared/src.md#feeschedule)

##### itemHasActiveReservation?

> `optional` **itemHasActiveReservation?**: `boolean`

##### policy

> **policy**: [`NegotiationPolicy`](#negotiationpolicy)

##### roundCount

> **roundCount**: `number`

***

### IngestedOfferResult

#### Properties

##### competingOpenChannels

> **competingOpenChannels**: `number`

##### duplicate

> **duplicate**: `boolean`

##### roundCount

> **roundCount**: `number`

##### threadId

> **threadId**: `string`

##### version

> **version**: `number`

***

### IngestOfferInput

#### Properties

##### bindingMode

> **bindingMode**: [`BindingMode`](../../shared/src.md#bindingmode-1)

##### buyerHandle

> **buyerHandle**: `string`

##### buyerMessage?

> `optional` **buyerMessage?**: `string` \| `null`

##### buyerOfferCents

> **buyerOfferCents**: `number`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channelListingId

> **channelListingId**: `string`

##### estimatedNetCents

> **estimatedNetCents**: `number`

##### expiresAt?

> `optional` **expiresAt?**: `Date` \| `null`

##### externalThreadId

> **externalThreadId**: `string`

##### idempotencyKey

> **idempotencyKey**: `string`

##### itemId

> **itemId**: `string`

***

### LocalChatDecision

#### Properties

##### action

> **action**: [`LocalChatAction`](#localchataction)

##### counterCents?

> `optional` **counterCents?**: `number`

##### offerCents?

> `optional` **offerCents?**: `number`

##### rationale

> **rationale**: `string`

##### replyText?

> `optional` **replyText?**: `string`

***

### LocalChatEvalParams

#### Properties

##### conditionLabel?

> `optional` **conditionLabel?**: `string`

##### itemId

> **itemId**: `string`

##### maxCounterRounds?

> `optional` **maxCounterRounds?**: `number`

##### message

> **message**: `string`

##### roundCount?

> `optional` **roundCount?**: `number`

***

### LocalChatEvaluation

#### Properties

##### decision

> **decision**: [`LocalChatDecision`](#localchatdecision)

##### item

> **item**: `object`

###### auto\_accept\_price\_cents

> **auto\_accept\_price\_cents**: `number` \| `null`

###### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

###### id

> **id**: `string`

###### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

###### status

> **status**: `"Unlisted"` \| `"Listed"` \| `"Sale Pending"` \| `"Sold"` \| `"Removed"` \| `"Donated"` \| `"Discarded"` = `itemStatusColumn`

###### title

> **title**: `string`

***

### LocalChatInput

#### Properties

##### askCents

> **askCents**: `number`

##### autoAcceptCents

> **autoAcceptCents**: `number` \| `null`

##### autoAcceptEnabled?

> `optional` **autoAcceptEnabled?**: `boolean`

##### autoCounterEnabled?

> `optional` **autoCounterEnabled?**: `boolean`

##### autoDeclineEnabled?

> `optional` **autoDeclineEnabled?**: `boolean`

##### conditionLabel?

> `optional` **conditionLabel?**: `string`

##### counterStrategy?

> `optional` **counterStrategy?**: [`CounterStrategy`](#counterstrategy-2)

##### floorCents

> **floorCents**: `number`

##### maxCounterRounds?

> `optional` **maxCounterRounds?**: `number`

##### message

> **message**: `string`

##### roundCount?

> `optional` **roundCount?**: `number`

***

### LocalChatOutcomeParams

#### Properties

##### buyerHandle

> **buyerHandle**: `string`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channelListingId

> **channelListingId**: `string`

##### decision

> **decision**: [`LocalChatDecision`](#localchatdecision)

##### externalMessageId

> **externalMessageId**: `string`

##### externalThreadId

> **externalThreadId**: `string`

##### itemId

> **itemId**: `string`

##### message

> **message**: `string`

***

### NegotiationDashboardCounts

#### Properties

##### activeReservations

> **activeReservations**: `number`

##### expiredReservations

> **expiredReservations**: `number`

##### openOffers

> **openOffers**: `number`

***

### NegotiationPolicy

#### Properties

##### autoAcceptEnabled

> **autoAcceptEnabled**: `boolean`

##### autoCounterEnabled

> **autoCounterEnabled**: `boolean`

##### autoDeclineEnabled

> **autoDeclineEnabled**: `boolean`

##### counterStrategy

> **counterStrategy**: [`CounterStrategy`](#counterstrategy-2)

##### maxCounterRounds

> **maxCounterRounds**: `number`

##### offersEnabled

> **offersEnabled**: `boolean`

##### proactiveOffersEnabled

> **proactiveOffersEnabled**: `boolean`

##### staleDaysFloorRelaxBps

> **staleDaysFloorRelaxBps**: `number`

***

### OfferEventRow

#### Properties

##### actor

> **actor**: `string`

##### amount\_cents

> **amount\_cents**: `number` \| `null`

##### created\_at

> **created\_at**: `string`

##### event\_type

> **event\_type**: `string`

##### id

> **id**: `string`

##### message

> **message**: `string` \| `null`

##### rationale

> **rationale**: `string` \| `null`

***

### OfferThreadListRow

#### Properties

##### acquisition\_cost\_cents

> **acquisition\_cost\_cents**: `number`

##### auto\_accept\_price\_cents

> **auto\_accept\_price\_cents**: `number` \| `null`

##### binding\_mode

> **binding\_mode**: [`BindingMode`](../../shared/src.md#bindingmode-1)

##### buyer\_handle

> **buyer\_handle**: `string`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channel\_listing\_id

> **channel\_listing\_id**: `string`

##### current\_turn

> **current\_turn**: `string`

##### expires\_at

> **expires\_at**: `string` \| `null`

##### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### item\_title

> **item\_title**: `string`

##### latest\_buyer\_offer\_cents

> **latest\_buyer\_offer\_cents**: `number` \| `null`

##### latest\_seller\_counter\_cents

> **latest\_seller\_counter\_cents**: `number` \| `null`

##### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

##### round\_count

> **round\_count**: `number`

##### status

> **status**: `string`

##### updated\_at

> **updated\_at**: `string`

##### version

> **version**: `number`

***

### OfferThreadWithCard

#### Properties

##### decisionCard

> **decisionCard**: [`AssistedDecisionCard`](#assisteddecisioncard) \| `null`

##### thread

> **thread**: [`OfferThreadListRow`](#offerthreadlistrow)

***

### ProactiveOfferCalculation

#### Properties

##### eligible

> **eligible**: `boolean`

##### offeredPriceCents

> **offeredPriceCents**: `number` \| `null`

##### reason

> **reason**: `string`

##### shippingDiscountCents

> **shippingDiscountCents**: `number`

***

### RecordOutboundOfferInput

#### Properties

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### channelListingId

> **channelListingId**: `string`

##### currentAskCents

> **currentAskCents**: `number`

##### externalOfferId?

> `optional` **externalOfferId?**: `string` \| `null`

##### offeredPriceCents

> **offeredPriceCents**: `number`

##### shippingDiscountCents?

> `optional` **shippingDiscountCents?**: `number`

##### status

> **status**: `"sent"` \| `"suggested"` \| `"skipped_floor"`

##### ttlHours?

> `optional` **ttlHours?**: `number`

***

### ReservationListRow

#### Properties

##### agreed\_price\_cents

> **agreed\_price\_cents**: `number` \| `null`

##### buyer\_label

> **buyer\_label**: `string` \| `null`

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### created\_at

> **created\_at**: `string`

##### expires\_at

> **expires\_at**: `string`

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### item\_title

> **item\_title**: `string`

##### kind

> **kind**: `string`

##### status

> **status**: `string`

***

### RespondOfferInput

#### Properties

##### counterCents?

> `optional` **counterCents?**: `number`

##### decision

> **decision**: `"accept"` \| `"counter"` \| `"decline"`

##### expectedVersion

> **expectedVersion**: `number`

##### rationale?

> `optional` **rationale?**: `string`

##### threadId

> **threadId**: `string`

***

### SagaAcceptParams

#### Properties

##### agreedPriceCents

> **agreedPriceCents**: `number`

##### bindingMode

> **bindingMode**: [`BindingMode`](../../shared/src.md#bindingmode-1)

##### channel

> **channel**: [`ChannelId`](../../shared/src.md#channelid)

##### expectedVersion

> **expectedVersion**: `number`

##### externalAcceptFn

> **externalAcceptFn**: () => `Promise`\<`void`\>

###### Returns

`Promise`\<`void`\>

##### idempotencyKey

> **idempotencyKey**: `string`

##### itemId

> **itemId**: `string`

##### pool

> **pool**: [`DbPool`](../../shared/src.md#dbpool)

##### tenantId

> **tenantId**: `string`

##### threadId

> **threadId**: `string`

***

### SagaAcceptResult

#### Properties

##### error?

> `optional` **error?**: `string`

##### outcome

> **outcome**: `"accepted"` \| `"blocked_already_reserved"` \| `"compensated_external_failure"` \| `"occ_conflict"`

##### reservationId?

> `optional` **reservationId?**: `string`

***

### UpdateThreadOccInput

#### Properties

##### actor

> **actor**: `"seller_auto"` \| `"seller_manual"` \| `"system"`

##### amountCents?

> `optional` **amountCents?**: `number`

##### eventType

> **eventType**: `"accepted"` \| `"declined"` \| `"counter_sent"` \| `"superseded"`

##### expectedVersion

> **expectedVersion**: `number`

##### idempotencyKey

> **idempotencyKey**: `string`

##### newStatus

> **newStatus**: `"open"` \| `"awaiting_review"` \| `"accepted"` \| `"declined"` \| `"expired"` \| `"superseded_by_sale"`

##### newTurn

> **newTurn**: `"terminal"` \| `"seller"` \| `"buyer"`

##### rationale

> **rationale**: `string`

##### sellerCounterCents?

> `optional` **sellerCounterCents?**: `number`

##### threadId

> **threadId**: `string`

## Type Aliases

### CounterStrategy

> **CounterStrategy** = `"midpoint"` \| `"fixed_step_pct"` \| `"firm_at_auto_accept"` \| `"manual"`

***

### LocalChatAction

> **LocalChatAction** = `"reply"` \| `"accept"` \| `"counter"` \| `"decline"` \| `"manual_review"`

***

### OfferDecision

> **OfferDecision** = \{ `action`: `"accept"`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"counter"`; `counterCents`: `number`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"decline"`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"manual_review"`; `estimatedNetCents`: `number`; `rationale`: `string`; `suggestedCounterCents?`: `number`; \}

***

### ReservationKind

> **ReservationKind** = `"api_accept_inflight"` \| `"payment_pending"` \| `"local_pickup"`

## Variables

### CHANNEL\_NEGOTIATION\_PROFILES

> `const` **CHANNEL\_NEGOTIATION\_PROFILES**: `Readonly`\<`Record`\<[`ChannelId`](../../shared/src.md#channelid), [`ChannelNegotiationProfile`](#channelnegotiationprofile)\>\>

## Functions

### acquireItemReservation()

> **acquireItemReservation**(`tx`, `input`): `Promise`\<\{ `reservationId`: `string`; \}\>

Atomically acquires the sole `active` 1-of-1 reservation on `item_id`
and transitions `inventory.items` `Listed` → `Sale Pending` in the same transaction.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### input

[`AcquireReservationInput`](#acquirereservationinput)

#### Returns

`Promise`\<\{ `reservationId`: `string`; \}\>

***

### buildAssistedDecisionCard()

> **buildAssistedDecisionCard**(`params`): [`Result`](../../shared/src.md#result)\<[`AssistedDecisionCard`](#assisteddecisioncard), [`ValidationError`](../../shared/src.md#validationerror)\>

Generates an instant Level 2 / Level 3 Assisted Decision Card showing exact
net payout after channel fees vs. acquisition cost & floor, plus binding warnings.

#### Parameters

##### params

[`AssistedCardInput`](#assistedcardinput)

#### Returns

[`Result`](../../shared/src.md#result)\<[`AssistedDecisionCard`](#assisteddecisioncard), [`ValidationError`](../../shared/src.md#validationerror)\>

***

### computeDesiredNativeRules()

> **computeDesiredNativeRules**(`channel`, `offersEnabled`, `bounds`): [`DesiredNativeRules`](#desirednativerules)

Computes exact Level 0 native rules for a marketplace ("closest to the service").

#### Parameters

##### channel

[`ChannelId`](../../shared/src.md#channelid)

##### offersEnabled

`boolean`

##### bounds

[`ChannelPriceBounds`](#channelpricebounds)

#### Returns

[`DesiredNativeRules`](#desirednativerules)

***

### computeEbayWatcherOffer()

> **computeEbayWatcherOffer**(`tx`, `params`): `Promise`\<[`ProactiveOfferCalculation`](#proactiveoffercalculation)\>

Computes a floor-clamped seller-initiated offer for eBay Sell Negotiation API.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelFloorCents

`number`

###### channelListingId

`string`

###### currentAskCents

`number`

###### targetDiscountBps?

`number`

#### Returns

`Promise`\<[`ProactiveOfferCalculation`](#proactiveoffercalculation)\>

***

### computePoshmarkNextOtl()

> **computePoshmarkNextOtl**(`tx`, `params`): `Promise`\<[`ProactiveOfferCalculation`](#proactiveoffercalculation)\>

Computes the next legal Poshmark Offer-to-Likers (OTL) price (at least 10% below 90-day min, at or above floor).

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### channelFloorCents

`number`

###### channelListingId

`string`

###### currentAskCents

`number`

###### shippingDiscountCents?

`number`

#### Returns

`Promise`\<[`ProactiveOfferCalculation`](#proactiveoffercalculation)\>

***

### countAndNotifyCompetingChannels()

> **countAndNotifyCompetingChannels**(`tx`, `itemId`, `alertSink?`, `alertLinks?`): `Promise`\<`number`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### itemId

`string`

##### alertSink?

[`AlertSink`](../../shared/src.md#alertsink)

##### alertLinks?

[`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

#### Returns

`Promise`\<`number`\>

***

### evaluateLocalChatForItem()

> **evaluateLocalChatForItem**(`tx`, `params`): `Promise`\<[`LocalChatEvaluation`](#localchatevaluation)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

[`LocalChatEvalParams`](#localchatevalparams)

#### Returns

`Promise`\<[`LocalChatEvaluation`](#localchatevaluation)\>

***

### evaluateLocalChatMessage()

> **evaluateLocalChatMessage**(`input`): [`LocalChatDecision`](#localchatdecision)

Deterministic reply/offer policy for free-text Facebook Marketplace chats.

#### Parameters

##### input

[`LocalChatInput`](#localchatinput)

#### Returns

[`LocalChatDecision`](#localchatdecision)

***

### evaluateOffer()

> **evaluateOffer**(`params`): [`Result`](../../shared/src.md#result)\<[`OfferDecision`](#offerdecision), [`ValidationError`](../../shared/src.md#validationerror)\>

Pure deterministic 4-band offer evaluator.

#### Parameters

##### params

[`EvaluateOfferInput`](#evaluateofferinput)

#### Returns

[`Result`](../../shared/src.md#result)\<[`OfferDecision`](#offerdecision), [`ValidationError`](../../shared/src.md#validationerror)\>

***

### executeSagaAcceptOffer()

> **executeSagaAcceptOffer**(`params`): `Promise`\<[`SagaAcceptResult`](#sagaacceptresult)\>

Executes the 3-step Saga Pivot protocol for accepting a binding Level 1 API offer on a 1-of-1 item.

#### Parameters

##### params

[`SagaAcceptParams`](#sagaacceptparams)

#### Returns

`Promise`\<[`SagaAcceptResult`](#sagaacceptresult)\>

***

### getNegotiationDashboardCounts()

> **getNegotiationDashboardCounts**(`tx`): `Promise`\<[`NegotiationDashboardCounts`](#negotiationdashboardcounts)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

#### Returns

`Promise`\<[`NegotiationDashboardCounts`](#negotiationdashboardcounts)\>

***

### getOfferThreadDetail()

> **getOfferThreadDetail**(`tx`, `threadId`): `Promise`\<\{ `decisionCard`: [`AssistedDecisionCard`](#assisteddecisioncard) \| `null`; `events`: [`OfferEventRow`](#offereventrow)[]; `thread`: [`OfferThreadListRow`](#offerthreadlistrow); \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### threadId

`string`

#### Returns

`Promise`\<\{ `decisionCard`: [`AssistedDecisionCard`](#assisteddecisioncard) \| `null`; `events`: [`OfferEventRow`](#offereventrow)[]; `thread`: [`OfferThreadListRow`](#offerthreadlistrow); \}\>

***

### handleExpiredReservation()

> **handleExpiredReservation**(`tx`, `reservation`, `alertSink?`): `Promise`\<`"released"` \| `"alerted"` \| `"skipped"`\>

Handles an expired active reservation inside a tenant-pinned transaction:
auto-releases crashed `api_accept_inflight` locks, or stamps `expiry_alerted_at`
and fires a single high-priority ntfy alert for expired `local_pickup` / `payment_pending` holds.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### reservation

###### id

`string`

###### kind

[`ReservationKind`](#reservationkind)

##### alertSink?

[`AlertSink`](../../shared/src.md#alertsink)

#### Returns

`Promise`\<`"released"` \| `"alerted"` \| `"skipped"`\>

***

### ingestInboundOffer()

> **ingestInboundOffer**(`tx`, `input`, `alertSink?`, `alertLinks?`): `Promise`\<[`IngestedOfferResult`](#ingestedofferresult)\>

Idempotently ingests an inbound offer into `negotiation.threads` (bumping OCC `version`)
and appends an immutable row to `negotiation.offer_events`.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### input

[`IngestOfferInput`](#ingestofferinput)

##### alertSink?

[`AlertSink`](../../shared/src.md#alertsink)

##### alertLinks?

[`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

#### Returns

`Promise`\<[`IngestedOfferResult`](#ingestedofferresult)\>

***

### listActiveOffers()

> **listActiveOffers**(`tx`, `onlyActive?`): `Promise`\<[`OfferThreadWithCard`](#offerthreadwithcard)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### onlyActive?

`boolean` = `true`

#### Returns

`Promise`\<[`OfferThreadWithCard`](#offerthreadwithcard)[]\>

***

### listExpiredActiveReservations()

> **listExpiredActiveReservations**(`tx`, `limit?`): `Promise`\<`object`[]\>

Dispatcher query: lists expired active reservations that need action, prioritizing
crashed `api_accept_inflight` locks first and skipping already-alerted operator holds.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### limit?

`number` = `DEFAULT_EXPIRED_RESERVATIONS_LIMIT`

#### Returns

`Promise`\<`object`[]\>

***

### listReservations()

> **listReservations**(`tx`, `onlyActive?`): `Promise`\<[`ReservationListRow`](#reservationlistrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### onlyActive?

`boolean` = `true`

#### Returns

`Promise`\<[`ReservationListRow`](#reservationlistrow)[]\>

***

### markNativeRulesApplied()

> **markNativeRulesApplied**(`tx`, `channelListingId`, `applied`): `Promise`\<`void`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### channelListingId

`string`

##### applied

[`DesiredNativeRules`](#desirednativerules)

#### Returns

`Promise`\<`void`\>

***

### notifyOfferAwaitingReview()

> **notifyOfferAwaitingReview**(`alertSink`, `params`, `alertLinks?`): `Promise`\<`string` \| `undefined`\>

#### Parameters

##### alertSink

[`AlertSink`](../../shared/src.md#alertsink) \| `undefined`

##### params

###### buyerOfferCents

`number`

###### channel

[`ChannelId`](../../shared/src.md#channelid)

###### estimatedNetCents

`number`

###### itemTitle

`string`

###### threadId

`string`

##### alertLinks?

[`AlertLinkBuilder`](../../shared/src.md#alertlinkbuilder)

#### Returns

`Promise`\<`string` \| `undefined`\>

***

### recordLocalChatOutcome()

> **recordLocalChatOutcome**(`tx`, `params`): `Promise`\<\{ `reservationId?`: `string`; `threadId?`: `string`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

[`LocalChatOutcomeParams`](#localchatoutcomeparams)

#### Returns

`Promise`\<\{ `reservationId?`: `string`; `threadId?`: `string`; \}\>

***

### recordOutboundOffer()

> **recordOutboundOffer**(`tx`, `params`): `Promise`\<`string`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

[`RecordOutboundOfferInput`](#recordoutboundofferinput)

#### Returns

`Promise`\<`string`\>

***

### releaseItemReservation()

> **releaseItemReservation**(`tx`, `reservationId`, `reason?`): `Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

Releases an `active` reservation and atomically reverts `inventory.items`
`Sale Pending` → `Listed` so paused online channels resume.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### reservationId

`string`

##### reason?

`"expired"` \| `"released"` = `'released'`

#### Returns

`Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

***

### releaseLocalPickupReservation()

> **releaseLocalPickupReservation**(`tx`, `reservationId`, `reason?`): `Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### reservationId

`string`

##### reason?

`"expired"` \| `"released"` = `'released'`

#### Returns

`Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

***

### resolveChannelBounds()

> **resolveChannelBounds**(`params`): [`ChannelPriceBounds`](#channelpricebounds)

Derives fee-adjusted channel floor & auto-accept thresholds from canonical
inventory bounds + channel fee profile. Never drops below targetNetFloorCents after fees.

#### Parameters

##### params

###### canonicalAutoAcceptCents

`number` \| `null`

###### canonicalFloorCents

`number` \| `null`

###### channel

[`ChannelId`](../../shared/src.md#channelid)

###### channelAskCents

`number`

###### feeProfile?

[`FeeSchedule`](../../shared/src.md#feeschedule)

###### targetNetFloorCents

`number` \| `null`

#### Returns

[`ChannelPriceBounds`](#channelpricebounds)

***

### respondToOfferThread()

> **respondToOfferThread**(`tx`, `input`): `Promise`\<\{ `decision`: `string`; `reservationId?`: `string`; `threadId`: `string`; \}\>

Applies an operator Accept / Counter / Decline decision with OCC version checking
and 1-of-1 reservation mutex protection on Accept.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### input

[`RespondOfferInput`](#respondofferinput)

#### Returns

`Promise`\<\{ `decision`: `string`; `reservationId?`: `string`; `threadId`: `string`; \}\>

***

### startLocalPickupReservation()

> **startLocalPickupReservation**(`tx`, `params`): `Promise`\<\{ `expiresAt`: `Date`; `reservationId`: `string`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

###### agreedPriceCents

`number`

###### buyerLabel

`string`

###### channel

[`ChannelId`](../../shared/src.md#channelid)

###### holdMinutes?

`number`

###### itemId

`string`

#### Returns

`Promise`\<\{ `expiresAt`: `Date`; `reservationId`: `string`; \}\>

***

### syncDesiredNativeRules()

> **syncDesiredNativeRules**(`tx`, `channelListingId`, `desired`): `Promise`\<\{ `needsPush`: `boolean`; `syncStatus`: `string`; \}\>

Upserts desired Level 0 native rules and detects whether an outbound push is needed.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### channelListingId

`string`

##### desired

[`DesiredNativeRules`](#desirednativerules)

#### Returns

`Promise`\<\{ `needsPush`: `boolean`; `syncStatus`: `string`; \}\>

***

### updateThreadWithOcc()

> **updateThreadWithOcc**(`tx`, `params`): `Promise`\<`boolean`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### params

[`UpdateThreadOccInput`](#updatethreadoccinput)

#### Returns

`Promise`\<`boolean`\>

***

### upgradeReservationToPaymentPending()

> **upgradeReservationToPaymentPending**(`tx`, `reservationId`, `ttlHours?`): `Promise`\<`boolean`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### reservationId

`string`

##### ttlHours?

`number` = `DEFAULT_PAYMENT_PENDING_HOURS`

#### Returns

`Promise`\<`boolean`\>

## References

### BindingMode

Re-exports [BindingMode](../../shared/src.md#bindingmode-1)

***

### NegotiationLevel

Re-exports [NegotiationLevel](../../shared/src.md#negotiationlevel-1)
