# domains/negotiation/src

## Interfaces

- [AcquireReservationInput](interfaces/AcquireReservationInput.md)
- [AssistedCardInput](interfaces/AssistedCardInput.md)
- [AssistedDecisionCard](interfaces/AssistedDecisionCard.md)
- [ChannelNegotiationProfile](interfaces/ChannelNegotiationProfile.md)
- [ChannelPriceBounds](interfaces/ChannelPriceBounds.md)
- [DesiredNativeRules](interfaces/DesiredNativeRules.md)
- [EvaluateOfferInput](interfaces/EvaluateOfferInput.md)
- [IngestedOfferResult](interfaces/IngestedOfferResult.md)
- [IngestOfferInput](interfaces/IngestOfferInput.md)
- [NegotiationDashboardCounts](interfaces/NegotiationDashboardCounts.md)
- [NegotiationPolicy](interfaces/NegotiationPolicy.md)
- [OfferEventRow](interfaces/OfferEventRow.md)
- [OfferThreadListRow](interfaces/OfferThreadListRow.md)
- [OfferThreadWithCard](interfaces/OfferThreadWithCard.md)
- [ProactiveOfferCalculation](interfaces/ProactiveOfferCalculation.md)
- [RecordOutboundOfferInput](interfaces/RecordOutboundOfferInput.md)
- [ReservationListRow](interfaces/ReservationListRow.md)
- [RespondOfferInput](interfaces/RespondOfferInput.md)
- [SagaAcceptParams](interfaces/SagaAcceptParams.md)
- [SagaAcceptResult](interfaces/SagaAcceptResult.md)
- [UpdateThreadOccInput](interfaces/UpdateThreadOccInput.md)

## Type Aliases

- [CounterStrategy](type-aliases/CounterStrategy.md)
- [OfferDecision](type-aliases/OfferDecision.md)
- [ReservationKind](type-aliases/ReservationKind.md)

## Variables

- [CHANNEL\_NEGOTIATION\_PROFILES](variables/CHANNEL_NEGOTIATION_PROFILES.md)

## Functions

- [acquireItemReservation](functions/acquireItemReservation.md)
- [buildAssistedDecisionCard](functions/buildAssistedDecisionCard.md)
- [computeDesiredNativeRules](functions/computeDesiredNativeRules.md)
- [computeEbayWatcherOffer](functions/computeEbayWatcherOffer.md)
- [computePoshmarkNextOtl](functions/computePoshmarkNextOtl.md)
- [countAndNotifyCompetingChannels](functions/countAndNotifyCompetingChannels.md)
- [evaluateOffer](functions/evaluateOffer.md)
- [executeSagaAcceptOffer](functions/executeSagaAcceptOffer.md)
- [getNegotiationDashboardCounts](functions/getNegotiationDashboardCounts.md)
- [getOfferThreadDetail](functions/getOfferThreadDetail.md)
- [handleExpiredReservation](functions/handleExpiredReservation.md)
- [ingestInboundOffer](functions/ingestInboundOffer.md)
- [listActiveOffers](functions/listActiveOffers.md)
- [listExpiredActiveReservations](functions/listExpiredActiveReservations.md)
- [listReservations](functions/listReservations.md)
- [markNativeRulesApplied](functions/markNativeRulesApplied.md)
- [notifyOfferAwaitingReview](functions/notifyOfferAwaitingReview.md)
- [recordOutboundOffer](functions/recordOutboundOffer.md)
- [releaseItemReservation](functions/releaseItemReservation.md)
- [releaseLocalPickupReservation](functions/releaseLocalPickupReservation.md)
- [resolveChannelBounds](functions/resolveChannelBounds.md)
- [respondToOfferThread](functions/respondToOfferThread.md)
- [startLocalPickupReservation](functions/startLocalPickupReservation.md)
- [syncDesiredNativeRules](functions/syncDesiredNativeRules.md)
- [updateThreadWithOcc](functions/updateThreadWithOcc.md)
- [upgradeReservationToPaymentPending](functions/upgradeReservationToPaymentPending.md)

## References

### BindingMode

Re-exports [BindingMode](../../../shared/src/type-aliases/BindingMode.md)

***

### NegotiationLevel

Re-exports [NegotiationLevel](../../../shared/src/type-aliases/NegotiationLevel.md)
