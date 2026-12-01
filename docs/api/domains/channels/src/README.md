# domains/channels/src

## Classes

- [ChannelCooldownError](classes/ChannelCooldownError.md)
- [ConnectorAuthRevokedError](classes/ConnectorAuthRevokedError.md)
- [ConnectorError](classes/ConnectorError.md)
- [ConnectorGatingError](classes/ConnectorGatingError.md)
- [ConnectorNotConfiguredError](classes/ConnectorNotConfiguredError.md)
- [ConnectorPlatformError](classes/ConnectorPlatformError.md)
- [ConnectorRateLimitedError](classes/ConnectorRateLimitedError.md)
- [OAuthCredentialManager](classes/OAuthCredentialManager.md)
- [UnsupportedCategoryError](classes/UnsupportedCategoryError.md)

## Interfaces

- [AdapterListingPayload](interfaces/AdapterListingPayload.md)
- [ChannelAdapter](interfaces/ChannelAdapter.md)
- [ChannelConnectionSummaryRow](interfaces/ChannelConnectionSummaryRow.md)
- [ChannelHttpClient](interfaces/ChannelHttpClient.md)
- [ChannelHttpClientOptions](interfaces/ChannelHttpClientOptions.md)
- [DiscogsAdapterConfig](interfaces/DiscogsAdapterConfig.md)
- [EbayAdapterConfig](interfaces/EbayAdapterConfig.md)
- [EbaySignatureHeader](interfaces/EbaySignatureHeader.md)
- [EtsyAdapterConfig](interfaces/EtsyAdapterConfig.md)
- [ListingPort](interfaces/ListingPort.md)
- [NegotiationRulesPort](interfaces/NegotiationRulesPort.md)
- [NormalizedInboundOffer](interfaces/NormalizedInboundOffer.md)
- [NormalizedOrder](interfaces/NormalizedOrder.md)
- [OAuthTokenPayload](interfaces/OAuthTokenPayload.md)
- [OfferApiPort](interfaces/OfferApiPort.md)
- [OrderSyncPort](interfaces/OrderSyncPort.md)
- [QueuedInboundWebhookRow](interfaces/QueuedInboundWebhookRow.md)
- [RegistryOptions](interfaces/RegistryOptions.md)
- [ReverbAdapterConfig](interfaces/ReverbAdapterConfig.md)
- [WebhookIngestResult](interfaces/WebhookIngestResult.md)

## Type Aliases

- [AdapterRemoteState](type-aliases/AdapterRemoteState.md)
- [CapabilityDescriptor](type-aliases/CapabilityDescriptor.md)
- [ChannelBindingMode](type-aliases/ChannelBindingMode.md)
- [ChannelExecutionMode](type-aliases/ChannelExecutionMode.md)
- [ListingMutationResult](type-aliases/ListingMutationResult.md)
- [PacingActionKind](type-aliases/PacingActionKind.md)
- [PublicKeyResolver](type-aliases/PublicKeyResolver.md)
- [WebhookChannel](type-aliases/WebhookChannel.md)
- [WebhookHttpStatus](type-aliases/WebhookHttpStatus.md)

## Variables

- [CIRCUIT\_FAILURE\_THRESHOLD](variables/CIRCUIT_FAILURE_THRESHOLD.md)
- [craigslistAdapter](variables/craigslistAdapter.md)
- [depopAdapter](variables/depopAdapter.md)
- [fbMarketplaceAdapter](variables/fbMarketplaceAdapter.md)
- [grailedAdapter](variables/grailedAdapter.md)
- [MAX\_WEBHOOK\_BODY\_BYTES](variables/MAX_WEBHOOK_BODY_BYTES.md)
- [mercariAdapter](variables/mercariAdapter.md)
- [NOT\_FOUND\_REMOTE\_STATE](variables/NOT_FOUND_REMOTE_STATE.md)
- [offerUpAdapter](variables/offerUpAdapter.md)
- [POSHMARK\_RELIST\_COOLDOWN\_DAYS](variables/POSHMARK_RELIST_COOLDOWN_DAYS.md)
- [POSHMARK\_SHARE\_CAP\_24H](variables/POSHMARK_SHARE_CAP_24H.md)
- [poshmarkAdapter](variables/poshmarkAdapter.md)
- [REPLAY\_TOLERANCE\_SECONDS](variables/REPLAY_TOLERANCE_SECONDS.md)
- [REVERB\_CONDITION\_UUIDS](variables/REVERB_CONDITION_UUIDS.md)
- [SUPPORTED\_WEBHOOK\_CHANNELS](variables/SUPPORTED_WEBHOOK_CHANNELS.md)
- [swappaAdapter](variables/swappaAdapter.md)
- [vintedAdapter](variables/vintedAdapter.md)

## Functions

- [assertActionCooldown](functions/assertActionCooldown.md)
- [assertConnectionAllowed](functions/assertConnectionAllowed.md)
- [assertPoshmarkRelistAllowed](functions/assertPoshmarkRelistAllowed.md)
- [assertPoshmarkShareAllowed](functions/assertPoshmarkShareAllowed.md)
- [assertSlidingWindowCap](functions/assertSlidingWindowCap.md)
- [assertValidSinceDate](functions/assertValidSinceDate.md)
- [checkProviderRateLimitHeaders](functions/checkProviderRateLimitHeaders.md)
- [createCatalogOnlyAdapter](functions/createCatalogOnlyAdapter.md)
- [createChannelHttpClient](functions/createChannelHttpClient.md)
- [createChannelRegistry](functions/createChannelRegistry.md)
- [createDiscogsAdapter](functions/createDiscogsAdapter.md)
- [createEbayAdapter](functions/createEbayAdapter.md)
- [createEtsyAdapter](functions/createEtsyAdapter.md)
- [createReverbAdapter](functions/createReverbAdapter.md)
- [getDegradedChannelCount](functions/getDegradedChannelCount.md)
- [ingestVerifiedWebhook](functions/ingestVerifiedWebhook.md)
- [isTimestampWithinReplayWindow](functions/isTimestampWithinReplayWindow.md)
- [listChannelConnections](functions/listChannelConnections.md)
- [listQueuedInboundWebhooks](functions/listQueuedInboundWebhooks.md)
- [markInboundWebhookStatus](functions/markInboundWebhookStatus.md)
- [parseValidDate](functions/parseValidDate.md)
- [recordCircuitFailure](functions/recordCircuitFailure.md)
- [recordCircuitSuccess](functions/recordCircuitSuccess.md)
- [recordPacingEvent](functions/recordPacingEvent.md)
- [setChannelAutomationConsent](functions/setChannelAutomationConsent.md)
- [startChannelOAuthConnect](functions/startChannelOAuthConnect.md)
- [toIsoDateOnly](functions/toIsoDateOnly.md)
- [verifyEbayEcdsaSignature](functions/verifyEbayEcdsaSignature.md)
- [verifyHmacSha256Signature](functions/verifyHmacSha256Signature.md)

## References

### createOAuth2RefreshFn

Re-exports [createOAuth2RefreshFn](../../../shared/src/functions/createOAuth2RefreshFn.md)

***

### createPkcePair

Re-exports [createPkcePair](../../../shared/src/functions/createPkcePair.md)

***

### RefreshTokenFn

Re-exports [RefreshTokenFn](../../../shared/src/type-aliases/RefreshTokenFn.md)
