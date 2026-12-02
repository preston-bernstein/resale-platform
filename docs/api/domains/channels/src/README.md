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
- [ChannelConnectionTestResult](interfaces/ChannelConnectionTestResult.md)
- [ChannelHttpClient](interfaces/ChannelHttpClient.md)
- [ChannelHttpClientOptions](interfaces/ChannelHttpClientOptions.md)
- [CompleteChannelOAuthParams](interfaces/CompleteChannelOAuthParams.md)
- [CompleteChannelOAuthResult](interfaces/CompleteChannelOAuthResult.md)
- [ConnectChannelPatParams](interfaces/ConnectChannelPatParams.md)
- [ConnectChannelPatResult](interfaces/ConnectChannelPatResult.md)
- [ConnectorLookupParams](interfaces/ConnectorLookupParams.md)
- [DiscogsAdapterConfig](interfaces/DiscogsAdapterConfig.md)
- [EbayAdapterConfig](interfaces/EbayAdapterConfig.md)
- [EbaySignatureHeader](interfaces/EbaySignatureHeader.md)
- [EtsyAdapterConfig](interfaces/EtsyAdapterConfig.md)
- [ExternalConnectorSummary](interfaces/ExternalConnectorSummary.md)
- [ExternalConnectorTestResult](interfaces/ExternalConnectorTestResult.md)
- [ExternalWebhookAdapterConfig](interfaces/ExternalWebhookAdapterConfig.md)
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
- [SaveAppCredentialsParams](interfaces/SaveAppCredentialsParams.md)
- [SaveAppCredentialsResult](interfaces/SaveAppCredentialsResult.md)
- [SaveExternalConnectorParams](interfaces/SaveExternalConnectorParams.md)
- [SaveExternalConnectorResult](interfaces/SaveExternalConnectorResult.md)
- [StartPersistedOAuthParams](interfaces/StartPersistedOAuthParams.md)
- [StartPersistedOAuthResult](interfaces/StartPersistedOAuthResult.md)
- [StoredPkcePayload](interfaces/StoredPkcePayload.md)
- [TestChannelConnectionParams](interfaces/TestChannelConnectionParams.md)
- [Tier1AppConfigPayload](interfaces/Tier1AppConfigPayload.md)
- [WebhookIngestResult](interfaces/WebhookIngestResult.md)

## Type Aliases

- [AdapterRemoteState](type-aliases/AdapterRemoteState.md)
- [CapabilityDescriptor](type-aliases/CapabilityDescriptor.md)
- [ChannelAuthMethod](type-aliases/ChannelAuthMethod.md)
- [ChannelBindingMode](type-aliases/ChannelBindingMode.md)
- [ChannelEnvironment](type-aliases/ChannelEnvironment.md)
- [ChannelExecutionMode](type-aliases/ChannelExecutionMode.md)
- [ListingMutationResult](type-aliases/ListingMutationResult.md)
- [PacingActionKind](type-aliases/PacingActionKind.md)
- [PublicKeyResolver](type-aliases/PublicKeyResolver.md)
- [Tier1ChannelId](type-aliases/Tier1ChannelId.md)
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
- [buildOAuthStateAad](functions/buildOAuthStateAad.md)
- [checkProviderRateLimitHeaders](functions/checkProviderRateLimitHeaders.md)
- [completeChannelOAuth](functions/completeChannelOAuth.md)
- [connectChannelPat](functions/connectChannelPat.md)
- [createCatalogOnlyAdapter](functions/createCatalogOnlyAdapter.md)
- [createChannelHttpClient](functions/createChannelHttpClient.md)
- [createChannelRegistry](functions/createChannelRegistry.md)
- [createDiscogsAdapter](functions/createDiscogsAdapter.md)
- [createEbayAdapter](functions/createEbayAdapter.md)
- [createEtsyAdapter](functions/createEtsyAdapter.md)
- [createExternalWebhookAdapter](functions/createExternalWebhookAdapter.md)
- [createReverbAdapter](functions/createReverbAdapter.md)
- [deleteExternalConnector](functions/deleteExternalConnector.md)
- [getChannelAuthMethod](functions/getChannelAuthMethod.md)
- [getDegradedChannelCount](functions/getDegradedChannelCount.md)
- [ingestVerifiedWebhook](functions/ingestVerifiedWebhook.md)
- [isTier1Channel](functions/isTier1Channel.md)
- [isTimestampWithinReplayWindow](functions/isTimestampWithinReplayWindow.md)
- [listChannelConnections](functions/listChannelConnections.md)
- [listConfiguredAppCredentialChannels](functions/listConfiguredAppCredentialChannels.md)
- [listExternalConnectorSummaries](functions/listExternalConnectorSummaries.md)
- [listQueuedInboundWebhooks](functions/listQueuedInboundWebhooks.md)
- [loadDecryptedAppCredentials](functions/loadDecryptedAppCredentials.md)
- [loadExternalWebhookAdapter](functions/loadExternalWebhookAdapter.md)
- [markInboundWebhookStatus](functions/markInboundWebhookStatus.md)
- [parseValidDate](functions/parseValidDate.md)
- [postSignedConnectorEvent](functions/postSignedConnectorEvent.md)
- [recordCircuitFailure](functions/recordCircuitFailure.md)
- [recordCircuitSuccess](functions/recordCircuitSuccess.md)
- [recordPacingEvent](functions/recordPacingEvent.md)
- [saveChannelAppCredentials](functions/saveChannelAppCredentials.md)
- [saveExternalConnector](functions/saveExternalConnector.md)
- [setChannelAutomationConsent](functions/setChannelAutomationConsent.md)
- [signConnectorPayload](functions/signConnectorPayload.md)
- [startChannelOAuthConnect](functions/startChannelOAuthConnect.md)
- [startPersistedOAuthConnect](functions/startPersistedOAuthConnect.md)
- [testChannelConnection](functions/testChannelConnection.md)
- [testExternalConnector](functions/testExternalConnector.md)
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
